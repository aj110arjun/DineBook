/** Manager personal information section on the profile page. */

import AccountInformation from "../../profile/AccountInformation.jsx";

/** Render the manager's account information. */
export default function ManagerInformation({ manager, ...props }) {
  return <AccountInformation account={manager} role="manager" {...props} />;
}
