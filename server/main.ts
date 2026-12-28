import { createApp } from './http.ts'

const port = Number(process.env.PORT || 4173)
const app = await createApp({
  dev: process.argv.includes('--dev'),
  token: process.env.LIVE_EVENT_TOKEN?.trim(),
  narrator: process.env.MC_URL,
  demo: process.env.SEED_DEMO !== 'false',
})
app.listen(port, '127.0.0.1', () => {
  console.log('Nusantara Live   http://127.0.0.1:' + port)
  console.log('OBS 9:16         http://127.0.0.1:' + port + '/overlay')
})
