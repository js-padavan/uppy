---
"@uppy/core": patch
---

Google Drive Picker / Google Photos Picker: request only the picker's own scope (`include_granted_scopes: false`). Before this, Google added every scope the user had already granted to the same Google Cloud project. When one of those was a YouTube scope, Google refused the request with "This request contains scopes that cannot be requested together".
