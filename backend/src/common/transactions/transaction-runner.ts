import { DataSource, EntityManager } from 'typeorm';

export type PostCommitHook = () => void | Promise<void>;

export interface TransactionContext {
  manager: EntityManager;
  afterCommit: (hook: PostCommitHook) => void;
}

/**
 * Runs a TypeORM database transaction and executes all registered afterCommit
 * hooks (such as Socket.IO broadcasts) ONLY after PostgreSQL commits cleanly.
 * If the transaction rolls back, no afterCommit hooks run.
 */
export async function runInTransaction<T>(
  dataSource: DataSource,
  work: (ctx: TransactionContext) => Promise<T>,
): Promise<T> {
  const postCommitHooks: PostCommitHook[] = [];

  const result = await dataSource.transaction(async (manager) => {
    return work({
      manager,
      afterCommit: (hook: PostCommitHook) => {
        postCommitHooks.push(hook);
      },
    });
  });

  for (const hook of postCommitHooks) {
    await hook();
  }

  return result;
}
