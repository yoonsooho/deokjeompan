import { getViewer } from '../lib/session';
import { Header, type Section } from './site-shell';

export async function SessionHeader({ query, current }: { query?: string; current?: Section }) {
  const account = await getViewer();
  return <Header query={query} current={current} signedIn={Boolean(account)} unread={account?.unread} />;
}
