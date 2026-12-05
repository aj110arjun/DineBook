/** Ledger download buttons for the admin platform ledger. */

import ManagerLedgerDownloads from "../manager/ManagerLedgerDownloads.jsx";

/** Render the ledger download buttons for the admin ledger. */
export default function AdminLedgerDownloads(props) {
  return <ManagerLedgerDownloads {...props} scope="admin" />;
}
