import { connect } from 'node:net';
import {
  CreateBucketCommand,
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { CONFIG, type Config } from '../config.js';

/** Object storage for evidence files. `available` is false when it is not configured. */
@Injectable()
export class Storage implements OnModuleInit {
  private readonly log = new Logger(Storage.name);
  private readonly client?: S3Client;
  private readonly signer?: S3Client; // signs links for the host the phone can reach
  readonly bucket?: string;

  constructor(@Inject(CONFIG) private readonly config: Config) {
    if (!config.S3_BUCKET) return;
    const make = (endpoint?: string) =>
      new S3Client({
        region: config.S3_REGION,
        // Otherwise the SDK signs a checksum of an empty body into upload links, and uploads fail.
        requestChecksumCalculation: 'WHEN_REQUIRED',
        responseChecksumValidation: 'WHEN_REQUIRED',
        ...(endpoint && { endpoint, forcePathStyle: true }),
        ...(config.S3_ACCESS_KEY_ID && {
          credentials: {
            accessKeyId: config.S3_ACCESS_KEY_ID,
            secretAccessKey: config.S3_SECRET_ACCESS_KEY ?? '',
          },
        }),
      });
    this.bucket = config.S3_BUCKET;
    this.client = make(config.S3_ENDPOINT);
    this.signer = make(config.S3_PUBLIC_ENDPOINT ?? config.S3_ENDPOINT);
  }

  get available() {
    return !!this.client && !!this.config.CLAMAV_HOST;
  }

  /** Local and test only: create the bucket if missing. Real buckets come from infrastructure. */
  async onModuleInit() {
    if (!this.client || !this.config.S3_ENDPOINT) return;
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      await this.client
        .send(new CreateBucketCommand({ Bucket: this.bucket }))
        .catch((err: unknown) => this.log.warn({ err }, 'could not create local bucket'));
    }
  }

  uploadUrl(key: string, mimeType: string) {
    return getSignedUrl(
      this.signer!,
      new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: mimeType }),
      { expiresIn: 900, signableHeaders: new Set(['content-type']) },
    );
  }

  downloadUrl(key: string, mimeType: string, fileName: string) {
    return getSignedUrl(
      this.signer!,
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ResponseContentType: mimeType,
        ResponseContentDisposition: `inline; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      }),
      { expiresIn: 300 },
    );
  }

  async size(key: string): Promise<number | null> {
    try {
      const h = await this.client!.send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return h.ContentLength ?? null;
    } catch {
      return null;
    }
  }

  async read(key: string): Promise<Buffer> {
    const res = await this.client!.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    return Buffer.from(await res.Body!.transformToByteArray());
  }

  async remove(keys: string[]) {
    if (!keys.length || !this.client) return;
    await this.client.send(
      new DeleteObjectsCommand({
        Bucket: this.bucket,
        Delete: { Objects: keys.map((Key) => ({ Key })), Quiet: true },
      }),
    );
  }

  /** clamd INSTREAM. Returns null when clean, else the signature name. Throws if clamd fails. */
  scan(data: Buffer): Promise<string | null> {
    return new Promise((resolve, reject) => {
      const socket = connect(this.config.CLAMAV_PORT, this.config.CLAMAV_HOST);
      let reply = '';
      socket.setTimeout(60_000, () => socket.destroy(new Error('clamd timeout')));
      socket.on('error', reject);
      socket.on('data', (d: Buffer) => (reply += d.toString()));
      socket.on('close', () => {
        const r = reply.replace(/\0/g, '').trim(); // "stream: OK" | "stream: <name> FOUND" | "... ERROR"
        if (r.endsWith('OK')) resolve(null);
        else if (r.endsWith('FOUND')) resolve(r.slice('stream: '.length, -' FOUND'.length));
        else reject(new Error(`clamd: ${r || 'no reply'}`));
      });
      socket.on('connect', () => {
        socket.write('zINSTREAM\0');
        for (let i = 0; i < data.length; i += 64 * 1024) {
          const chunk = data.subarray(i, i + 64 * 1024);
          const len = Buffer.alloc(4);
          len.writeUInt32BE(chunk.length);
          socket.write(len);
          socket.write(chunk);
        }
        socket.end(Buffer.alloc(4)); // zero-length chunk ends the stream
      });
    });
  }
}

/** The file must really be what it claims; the declared type is only a hint from the client. */
export function sniff(data: Buffer, mimeType: string): boolean {
  const starts = (...b: number[]) => b.every((v, i) => data[i] === v);
  switch (mimeType) {
    case 'image/jpeg':
      return starts(0xff, 0xd8, 0xff);
    case 'image/png':
      return starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case 'application/pdf':
      return data.subarray(0, 5).toString('latin1') === '%PDF-';
    case 'image/heic':
      return (
        data.subarray(4, 8).toString('latin1') === 'ftyp' &&
        ['heic', 'heix', 'mif1', 'msf1', 'heim', 'heis'].includes(
          data.subarray(8, 12).toString('latin1'),
        )
      );
    default:
      return false;
  }
}
