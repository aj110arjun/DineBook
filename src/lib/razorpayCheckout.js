/**
 * Loads Razorpay Checkout once per page (shared by the booking page and the
 * reservation details page, which can resume payment for a held booking).
 */
export const CHECKOUT_LOAD_ERROR =
  "The payment window could not be opened. Check your connection and try again.";

/** Load the Razorpay Checkout script once; resolves when `window.Razorpay` is available. */
export function loadRazorpayCheckout() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let script = document.querySelector("script[data-razorpay-checkout]");
    if (!script) {
      script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.dataset.razorpayCheckout = "true";
      document.body.appendChild(script);
    }
    script.addEventListener("load", resolve, { once: true });
    // Reject with a real Error: callers show `error.message` to the guest.
    script.addEventListener(
      "error",
      () => reject(new Error(CHECKOUT_LOAD_ERROR)),
      { once: true },
    );
  });
}
