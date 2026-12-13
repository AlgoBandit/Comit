import { renderToStaticMarkup } from 'react-dom/server';
import { Messages } from './pages';

describe('admin renders user text as text', () => {
  it('escapes markup in support messages', () => {
    const html = renderToStaticMarkup(
      <Messages
        messages={[
          {
            id: '1',
            fromSupport: false,
            authorName: null,
            body: '<img src=x onerror=alert(1)><script>alert(2)</script>',
            createdAt: '2026-12-13T10:00:00Z',
          },
          {
            id: '2',
            fromSupport: true,
            authorName: '<b>Eve</b>',
            body: 'javascript:alert(3)',
            createdAt: '2026-12-13T10:00:00Z',
          },
        ]}
      />,
    );
    expect(html).not.toMatch(/<img|<script|<b>/);
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;&lt;script&gt;');
    expect(html).toContain('&lt;b&gt;Eve&lt;/b&gt;');
  });
});
