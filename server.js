import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = 3000;
const HOST = '0.0.0.0';

const staticDir = path.join(__dirname, 'aaa');
const entryFile = path.join(staticDir, 'Inde.html');

app.use('/aaa', express.static(staticDir));
app.use(express.static(staticDir));

app.get('/', (_req, res) => {
  res.sendFile(entryFile);
});

app.use((_req, res) => {
  res.sendFile(entryFile);
});

app.listen(PORT, HOST, () => {
  console.log(`Server running at http://${HOST}:${PORT}`);
});
