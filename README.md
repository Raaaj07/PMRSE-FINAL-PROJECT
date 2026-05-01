# P-MRSE — Privacy-Preserving Multi-Ranked Search Environment

P-MRSE is a secure cloud storage and search system. Files are **compressed** and **encrypted** before storage, and users can search through them without ever decrypting them using **cryptographic trapdoors**. 

**Zero Plaintext Leakage**: The server never sees the plaintext files, plaintext keywords, or logs the search keywords. It only operates on hashes and AES-encrypted blobs.

## Tech Stack
- **Frontend**: React + Vite + Tailwind CSS + Framer Motion (Dark Glassmorphism UI)
- **Backend**: Node.js + Express
- **Database**: MongoDB + Mongoose
- **Security**: AES-256-CBC, RSA-2048, HMAC-SHA256, Speakeasy TOTP
- **Ranking**: ATEES Algorithm (Adaptive TF-IDF + Exponential Freshness Score)

---

## 🚀 Setup & Installation

### 1. Requirements
- Node.js (v18+)
- MongoDB (v5+) running locally on `mongodb://localhost:27017`

### 2. Backend Setup
```bash
cd pmrse-backend
npm install
```

Ensure the `.env` file exists in `pmrse-backend/` with the following:
```env
PORT=5000
MONGODB_URI=mongodb://localhost:27017/pmrse

JWT_SECRET=pmrse_super_secure_jwt_secret_key_32x
JWT_REFRESH_SECRET=pmrse_refresh_jwt_secret_key_32chars

AES_KEY=pmrse_aes_256_key_exactly_32chars!
HMAC_SECRET=pmrse_hmac_secret_key_32chars_here!

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password

FRONTEND_URL=http://localhost:3000
TOP_K=10
```

Start the backend:
```bash
npm run dev
# OR
node server.js
```
*Note: On first startup, the backend automatically seeds the admin user.*

### 3. Frontend Setup
```bash
cd pmrse-frontend
npm install
```
Start the frontend:
```bash
npm run dev
```
Navigate to `http://localhost:3000`.

---

## 🔑 Default Admin Account
- **Username**: `admin`
- **Email**: `admin@pmrse.local`
- **Password**: `Admin@12345`

---

## 🏗 System Architecture

### 1. Upload Pipeline (Owner)
1. Extract plaintext keywords filtering out stopwords.
2. Compress original file buffer using `zlib.deflate`.
3. Encrypt the compressed buffer with `AES-256-CBC`.
4. Generate `MD5` checksum of the original buffer.
5. Sign the checksum using the uploader's `RSA-2048` private key.
6. Store file blob in MongoDB.
7. Generate `HMAC-SHA256` trapdoors for each extracted keyword and batch insert into the `EncryptedIndex`.

### 2. Download Pipeline (All roles)
1. Re-validate permissions (File Owner, Admin, or Shared User).
2. Decrypt Blob with `AES-256`.
3. Decompress Blob with `zlib.inflate`.
4. Verify `MD5` checksum matches to ensure integrity.
5. Stream plaintext file back to client.

### 3. Secure Search Pipeline (Searcher)
1. Hash query keywords into `HMAC-SHA256` trapdoors on the backend (zero plaintext logged).
2. Optional **Fuzzy Mode**: Compare Levenshtein distance (v <= 2) against the keyword shadow map.
3. Match trapdoors against `EncryptedIndex`.
4. Run matches through the **ATEES Algorithm** (TF-IDF * 0.85 + Freshness Boost * 0.15).
5. Sort descending and return Top-K matches.

### 4. Auth & Two-Factor
- **TOTP (Speakeasy)**: Standard Time-Based One Time Password integration.
- **RSA Key Pairs**: Generated on user registration. Private key is symmetrically encrypted using `AES-256` on the server so direct DB access does not compromise user private keys.
