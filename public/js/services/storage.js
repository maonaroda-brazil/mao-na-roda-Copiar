// Fotos e áudios ficam no Supabase Storage, na pasta da própria pessoa.
import { sb, ok } from './client.js';

export const BUCKETS = ['worker-photos', 'worker-audio', 'opportunity-audio'];
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/aac': 'aac', 'audio/x-m4a': 'm4a' };

// Envia e devolve o endereço PERMANENTE do arquivo (não é endereço temporário do navegador).
export async function uploadFile(bucket, uid, blob) {
  const type = String(blob.type || '').split(';')[0];
  const ext = EXT[type];
  if (!ext) throw new Error('MNR: Esse tipo de arquivo não é aceito.');
  const path = `${uid}/${crypto.randomUUID()}.${ext}`;
  ok(await sb.storage.from(bucket).upload(path, blob, { contentType: type, upsert: false }));
  return sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
function pathOf(bucket, url) {
  const marker = `/${bucket}/`;
  const i = String(url || '').indexOf(marker);
  return i < 0 ? null : decodeURIComponent(String(url).slice(i + marker.length).split('?')[0]);
}
export async function removeByUrl(bucket, url) {
  const p = pathOf(bucket, url);
  if (p) await sb.storage.from(bucket).remove([p]); // melhor esforço: se falhar, o cadastro já foi salvo
}
// Usado ao excluir a conta: apaga todos os arquivos da pasta da pessoa.
export async function removeAllMine(uid) {
  for (const b of BUCKETS) {
    const files = ok(await sb.storage.from(b).list(uid, { limit: 200 })) || [];
    if (files.length) ok(await sb.storage.from(b).remove(files.map((f) => `${uid}/${f.name}`)));
  }
}
