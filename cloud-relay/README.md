# Vardenk Sıfır-Bilgi Bulut Eşitleme Relay Sunucusu

Vardenk için sıfır harici bağımlılığa sahip, yalnızca istemci tarafında şifrelenmiş (`vardenk-e2ee-v1`) verileri saklayan açık kaynaklı eşitleme sunucusu.

## Güvenlik ve Sıfır-Bilgi Sözleşmesi

- **Düz metin kesinlikle yasaktır:** Sunucu yalnızca geçerli `vardenk-e2ee-v1` (`AES-256-GCM` + `PBKDF2-SHA256`) şifreli zarfları kabul eder. Şifrelenmemiş gelir/gider verisi veya eksik zarf yapıları HTTP `422 PLAIN_TEXT_FORBIDDEN` ile reddedilir.
- **Anahtar saklanmaz:** `POST /v1/vaults` ile üretilen `syncKey` istemciye bir kez döner; sunucu veritabanına yalnızca tuzlu `SHA-256` özetini (`auth_salt`, `auth_hash`) yazar ve sabit-zamanlı doğrulama uygular.
- **Taşıma sınırları:** Azami yük boyutu `5 MiB` (`413`), IP başına kayan pencere hız sınırlaması varsayılan `120 istek/dakika` (`429`), çakışma koruması `If-Match` (`409`) ve önbellek tasarrufu `If-None-Match` (`304`) desteklenir.
- **Sıfır bağımlılık:** `npm install` gerekmez. Doğrudan Node.js 24 yerleşik `node:http` ve `node:sqlite` (`WAL` modu) veya Cloudflare Workers + KV üzerinde çalışır.

## API Sözleşmesi

| Yöntem | Yol | Açıklama |
| --- | --- | --- |
| `GET` | `/health` | Sağlık ve protokol kontrolü (`vardenk-e2ee-v1`, `zeroKnowledge: true`) |
| `POST` | `/v1/vaults` | Yeni anonim kasa oluşturur (`201`: `vaultId`, `syncKey`, `etag`). İsteğe bağlı ilk `vardenk-e2ee-v1` zarfı kabul eder. |
| `GET` | `/v1/vaults/:vaultId` | `Authorization: Bearer <syncKey>` gerektirir. `If-None-Match` eşleşirse `304`, kasa boşsa `404`, doluysa `200` + `{ ok, vaultId, etag, updatedAt, envelope }`. |
| `PUT` | `/v1/vaults/:vaultId` | `Authorization: Bearer <syncKey>` gerektirir. İsteğe bağlı `If-Match` uyuşmazsa `409`, düz metin gönderilirse `422`, geçerli zarfta `200` + yeni `etag`. |
| `DELETE` | `/v1/vaults/:vaultId` | `Authorization: Bearer <syncKey>` gerektirir. Kasayı kalıcı siler (`204 No Content`). |

## Kurulum Seçenekleri

### 1. Doğrudan Node.js 24

```bash
PORT=8787 HOST=127.0.0.1 node cloud-relay/server.mjs
```

### 2. Docker / Docker Compose (Önerilen Kendi Sunucunuz)

```bash
cd cloud-relay
docker compose up -d --build
```

Üretimde TLS sonlandırma için Caddy veya Nginx reverse proxy önünde `TRUST_PROXY=1` ile çalıştırın.

### 3. Cloudflare Workers + KV

```bash
cd cloud-relay
npx wrangler kv namespace create VARDENK_VAULTS
# Dönen KV namespace kimliğini wrangler.toml içine yazın
npx wrangler deploy
```

## English Summary

Zero-dependency, zero-knowledge sync relay for Vardenk (`vardenk-e2ee-v1`). Runs natively on Node.js 24 (`node:sqlite` WAL) or Cloudflare Workers + KV. Rejects plaintext state with HTTP `422 PLAIN_TEXT_FORBIDDEN`, hashes Bearer sync keys with salted SHA-256 + constant-time verification, and supports conditional `ETag` (`304` / `409`), `5 MiB` payload limit (`413`), and sliding-window per-IP rate limiting (`429`).
