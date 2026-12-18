import dotenv from 'dotenv'
import path from 'node:path'
import { cleanupTestVendorInvoices } from './helpers/cleanup'

export default async function globalTeardown() {
  dotenv.config({
    path: path.resolve(process.cwd(), '.env.test'),
    override: false,
  })

  await cleanupTestVendorInvoices()
}
