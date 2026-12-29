# Connecting your own app

Any app, such as one for the iPhone, can use the same door as the web app. All messages are JSON.

## 1. Sign in

Show the owner a field for the address and the pairing code, or read the QR code. It holds `https://ADDRESS/#pair=XXXX-XXXX`.

```bash
curl -X POST https://ADDRESS/api/pair -H 'content-type: application/json' \
  -d '{"code":"XXXX-XXXX","device":"My iPhone","key":true}'
# {"key":"..."}
```

With a name and password it is `POST /api/login` with `{"name":"...","password":"...","device":"My iPhone","key":true}`.

Keep the key in the safe place of the system, such as the Keychain. Send it with every request as `Authorization: Bearer KEY`. The owner sees the device in Settings and can sign it out there; after that you get status 401.

`GET /api/hello` needs no key and tells the version and whether there is an owner.

## 2. Open the line

Open a WebSocket to `/ws` with the same `Authorization` header. Every question gets a number:

```json
{"id":1,"ask":"start"}
{"id":2,"ask":{"messages":{"chat":"CHAT_ID","before":null}}}
{"id":3,"ask":{"send":{"id":"a-new-id-from-the-app","chat":"CHAT_ID","text":"Hello","files":[]}}}
```

The answer has the same number: `{"answer":{"id":1,"answer":{"start":{...}}}}`, or `{"refused":{"id":1,"why":"gone"}}`. `start` holds everything for the first screen: agents, chats, open questions and who is at work.

In between, events come in by themselves as `{"event":{...}}`: a new `message`, a `part` of it, `more` text while an agent writes, and a `question` that needs a decision (`{"decide":{"question":"ID","choice":"..."}}`).

After a lost connection, open the line again, ask `start`, and ask the open chat for its messages. Use the same `id` when you send a message again: it is never delivered twice.

All questions, answers and events are in [`shared/src/lib.rs`](../shared/src/lib.rs) under `Ask`, `Answer` and `Event`.

## 3. Files

`POST /files?name=photo.jpg` with the file as the body gives a file that you can put in `files` of `send`. Download it from `/files/ID/NAME`. Both need the `Authorization` header.
