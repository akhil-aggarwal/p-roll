// TRIAL_EXPORT=1 makes plain files for the trial page, without the server part. Vercel ignores this.
const trial = process.env.TRIAL_EXPORT === '1';
export default trial
  ? { output: 'export', assetPrefix: './', pageExtensions: ['js'], env: { NEXT_PUBLIC_TRIAL_PAGE: '1' } }
  : { pageExtensions: ['server.js', 'js'], serverExternalPackages: ['firebase-admin'] };
