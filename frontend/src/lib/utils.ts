export { cn } from 'cn';

/**
 * A resized copy of a Cloudinary image that shows the WHOLE image (nothing cut off):
 * Cloudinary reads the size from the URL, e.g. `.../upload/c_pad,b_auto,w_400,h_225,f_auto,q_auto/...`.
 * c_pad = fit inside the box, b_auto = fill the empty space with a colour from the image's
 * edges, f_auto/q_auto = small modern format. (c_fill would crop the image to fill the box.)
 */
export function getCloudinaryThumbnail(url: string, width: number, height: number) {
  return url.replace('/upload/', `/upload/c_pad,b_auto,w_${width},h_${height},f_auto,q_auto/`);
}

/**
 * Stripe's publishable key, and whether it is a test key (D-004, D-022). While the platform runs
 * on Stripe test keys, the app shows a "Test environment" badge and the test-card hint. With a
 * live key they disappear by themselves.
 */
export const stripePublishableKey: string = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY ?? '';
export const isStripeTestMode = stripePublishableKey.startsWith('pk_test_');
