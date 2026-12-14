// Serveur local pour tester l'app : node serveur-dev.mjs puis http://localhost:5280
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const racine = import.meta.dirname;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.json': 'application/json' };

createServer(async (req, res) => {
  const chemin = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^([\\/]\.\.)+/, '');
  try {
    const corps = await readFile(join(racine, /[\\/]$/.test(chemin) ? chemin + 'index.html' : chemin));
    res.writeHead(200, { 'Content-Type': types[extname(chemin)] ?? 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }).end(corps);
  } catch { res.writeHead(404).end('Introuvable'); }
}).listen(5280, () => console.log('http://localhost:5280'));
