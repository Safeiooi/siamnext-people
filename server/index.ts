import { createApp } from './app.ts';
import { SqliteWorkspaceDb } from './db.ts';

const port = Number(process.env.PORT || 3001);
const db = new SqliteWorkspaceDb();
const app = createApp(db);

app.listen(port, () => {
  console.log(`SiamNext People API listening on http://localhost:${port}`);
});
