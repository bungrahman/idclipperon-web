export default function handler(req, res) {
  res.status(200).json({
    status: 'ok',
    version: '1.0.0',
    auth_required: !!(process.env.APP_ACCESS_TOKEN || '').trim(),
    license_required: process.env.LICENSE_REQUIRED === '1',
  })
}
