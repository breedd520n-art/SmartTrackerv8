# Smart TrackerV8 Braiins API

Server-side API service for Smart TrackerV8. The Braiins credential is read only from `BRAIINS_POOL_API_KEY` and is never returned to clients or logged.

## Routes

- `GET /health`
- `GET /api/braiins/profile`
- `GET /api/braiins/stats`
- `GET /api/braiins/workers`
- `GET /api/braiins/summary`

## Run locally

```bash
cp .env.example .env
npm install
npm start
```

Set the real key only in the server environment. Do not commit `.env` or place the key in frontend code. The endpoint paths remain environment-configurable so the deployment can match the access profile/API version enabled in the Braiins account.
