/** Interface exportée en fichiers statiques, servis par Electron sur app://ui/ */
export default {
  output: 'export',
  trailingSlash: true,
  images: { unoptimized: true },
  devIndicators: false,
  allowedDevOrigins: ['127.0.0.1'],
}
