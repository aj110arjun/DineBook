/** Local-only identity for previewing the customer home without a backend. */
export const demoCustomer = {
  id: "demo-customer",
  name: "Mia Sharma",
  email: "mia.sharma@demo.dinebook.local",
  role: "CUSTOMER",
  status: "ACTIVE",
};

/** `sessionStorage` key that marks the local demo customer session. */
export const demoSessionKey = "dinebook-demo-customer-session";
