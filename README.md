# UK Chart Player

A mobile-friendly personal web app that retrieves a historical UK Singles Chart, lets you review the Top 5, 10 or 20, matches selected tracks on YouTube, and creates a private YouTube Music playlist.

## Deploy

Import this repository into Vercel, then add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `APP_SECRET`, and `APP_URL` from `.env.example` as environment variables.

In Google Cloud, enable YouTube Data API v3 and create a Web application OAuth client. Add this redirect URI:

`https://YOUR-VERCEL-DOMAIN/api/auth-callback`

This personal project reads the public Official Charts historical page at request time. That page is the data source and its format can change; formal or commercial use should use licensed chart data.
