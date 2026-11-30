// The shop runs on Manila time; tests that build local dates must see the same zone on any machine.
process.env.TZ = 'Asia/Manila';
import 'fake-indexeddb/auto';
