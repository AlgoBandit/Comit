import 'reflect-metadata';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { RequestMethod } from '@nestjs/common';
import { AppModule } from '../src/app.module.js';
import { loadConfig } from '../src/config.js';
import { buildOpenApi, ROUTES } from '../src/openapi.js';

type Ctor = new (...args: never[]) => object;

/** Routes as NestJS sees them, read from controller decorators. */
function controllerRoutes(): string[] {
  const controllers = (AppModule.forRoot(loadConfig()).controllers ?? []) as Ctor[];
  const out: string[] = [];
  for (const c of controllers) {
    const base = String(Reflect.getMetadata(PATH_METADATA, c) ?? '').replace(/^\/|\/$/g, '');
    for (const name of Object.getOwnPropertyNames(c.prototype)) {
      const handler = (c.prototype as Record<string, unknown>)[name];
      if (name === 'constructor' || typeof handler !== 'function') continue;
      if (!Reflect.hasMetadata(PATH_METADATA, handler)) continue;
      const path = String(Reflect.getMetadata(PATH_METADATA, handler)).replace(/^\/|\/$/g, '');
      const method =
        RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler) as number]!.toLowerCase();
      const full = `/${[base, path].filter(Boolean).join('/')}`.replace(/:(\w+)/g, '{$1}');
      out.push(`${method} ${full}`);
    }
  }
  return out.sort();
}

it('documents exactly the routes the API serves', () => {
  expect(ROUTES.map((r) => `${r.method} ${r.path}`).sort()).toEqual(controllerRoutes());
});

it('builds a valid-looking OpenAPI 3.1 document', () => {
  const doc = buildOpenApi();
  expect(doc.openapi).toBe('3.1.0');
  const register = doc.paths['/auth/register']!.post as {
    requestBody: { content: Record<string, { schema: { required: string[] } }> };
  };
  expect(register.requestBody.content['application/json']!.schema.required).toEqual([
    'email',
    'password',
    'displayName',
  ]);
});
