// Third fix round (re-review 2, M-1; R3-8 to R3-10): a link to a repository that one device knows
// to be private and another does not. The device that knows writes a marker in its place (no
// address, no name); every other device writes the pulled marker back unchanged, keeps its own
// link, and never stores the marker as a link. So the pushes stop, and once the knowing device
// has synced, the gist never shows the address again. A link tombstone never carries an address.
import { describe, expect, it } from 'vitest';
import { sampleRepo } from '../../../tests/fixtures/repos';
import { setupGistServer, type GistServer } from '../../../tests/support/gist-server';
import { gistText } from '../../../tests/support/gist-payload-access';
import { testDevice, type TestDevice } from '../../../tests/support/gist-sync';
import { createLinkStore } from '@/features/links/link-store';
import { enableGistSync } from './gist-enable';
import { runGistSync, type GistSyncOutcome } from './gist-sync';

const SECRET = 'example-user/secret-plans';

function synced(outcome: GistSyncOutcome) {
  if (outcome.status !== 'synced') {
    throw new Error(`Expected a sync, got ${JSON.stringify(outcome)}`);
  }
  return outcome;
}

async function sync(...devices: readonly TestDevice[]): Promise<void> {
  for (const device of devices) {
    device.clock.advance(60_000);
    synced(await runGistSync(device.deps));
  }
}

const links = (device: TestDevice) => createLinkStore(device.db, { meta: device.deps.meta });

async function setup() {
  const server = setupGistServer();
  const b = testDevice('device-b');
  const added = await links(b).add({ repoId: 7 }, { url: `https://github.com/${SECRET}/issues` });
  const id = added.success ? added.data.id : '';
  // B does not know the repository is private: its first push shows the address (accepted).
  synced(await enableGistSync(b.deps));
  const a = testDevice('device-a');
  await a.db.repos.put(sampleRepo({ id: 5, fullName: SECRET, isPrivate: true }));
  synced(await enableGistSync(a.deps));
  return { server, a, b, id, gistId: server.ids()[0] ?? '' };
}

const textOf = (server: GistServer, id: string) => gistText(server, id);

describe('a link one device knows to be private (re-review 2, M-1)', () => {
  it('stops the pushes, and the gist never shows the address again', async () => {
    const { server, a, b, gistId } = await setup();
    expect(textOf(server, gistId)).not.toContain('secret-plans');

    await sync(b, a, b);
    const patches = server.calls('PATCH /gists/:id');
    for (let round = 0; round < 3; round += 1) {
      await sync(a, b);
      expect(textOf(server, gistId)).not.toContain('secret-plans');
    }

    expect(server.calls('PATCH /gists/:id') - patches).toBeLessThanOrEqual(1);
  });

  it('stops the pushes once the other device learns the repository is private too', async () => {
    const { server, a, b, gistId } = await setup();
    await sync(b, a);
    await b.db.repos.put(sampleRepo({ id: 5, fullName: SECRET, isPrivate: true }));
    await sync(b, a);
    const patches = server.calls('PATCH /gists/:id');
    for (let round = 0; round < 3; round += 1) {
      await sync(a, b);
    }

    expect(textOf(server, gistId)).not.toContain('secret-plans');
    expect(server.calls('PATCH /gists/:id') - patches).toBeLessThanOrEqual(1);
  });

  it('settles when two filtering devices hold different versions of the link (M3-1)', async () => {
    const { server, a, b, id } = await setup();
    await sync(b, a);
    await b.db.repos.put(sampleRepo({ id: 5, fullName: SECRET, isPrivate: true }));
    await sync(b, a);
    a.clock.advance(60_000);
    await links(a).updateTitle(id, 'Renamed on A');
    await sync(a, b);
    const patches = server.calls('PATCH /gists/:id');
    for (let round = 0; round < 3; round += 1) {
      await sync(a, b);
    }

    expect(server.calls('PATCH /gists/:id') - patches).toBe(0);
  });

  it('keeps the link on the device that has it, and gives a third device no bogus link', async () => {
    const { a, b, id } = await setup();
    const c = testDevice('device-c');
    synced(await enableGistSync(c.deps));
    await sync(b, a, c, b);

    expect((await b.db.links.get(id))?.url).toBe(`https://github.com/${SECRET}/issues`);
    expect((await a.db.links.get(id))?.url).toBe(`https://github.com/${SECRET}/issues`);
    expect(await c.db.links.count()).toBe(0);
  });

  it('sends the deletion of the link without its address', async () => {
    const { server, a, b, id, gistId } = await setup();
    await sync(b, a);
    await links(b).remove(id);
    await sync(b);

    expect(textOf(server, gistId)).not.toContain('secret-plans');
    await sync(a);
    expect((await a.db.links.get(id))?.deletedAt).not.toBeNull();
  });
});
