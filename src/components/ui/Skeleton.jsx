/** Skeleton primitives used to build loading placeholders that match the final layout. */

/** Single shimmering placeholder block with optional size and radius. */
export function Skeleton({
  width,
  height,
  radius,
  shape,
  animated = true,
  className = "",
  style,
  ...props
}) {
  return (
    <span
      {...props}
      aria-hidden="true"
      className={`db-skeleton ${shape === "circle" ? "is-circle" : ""} ${animated ? "" : "is-static"} ${className}`}
      style={{ width, height, borderRadius: radius, ...style }}
    />
  );
}
/** Placeholder for a paragraph of text. */
export function SkeletonText({ lines = 3 }) {
  return (
    <div className="db-skeleton-text">
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} width={index === lines - 1 ? "64%" : "100%"} />
      ))}
    </div>
  );
}
/** Placeholder for a content card, optionally with an image. */
export function SkeletonCard({ image = false }) {
  return (
    <div className="db-skeleton-card">
      {image && <Skeleton className="db-skeleton-image" />}
      <Skeleton width="44%" height="var(--space-5)" />
      <SkeletonText lines={2} />
      <Skeleton width="32%" height="var(--space-8)" />
    </div>
  );
}
/** Placeholder table rows for an existing `<tbody>`. */
export function SkeletonRows({ rows = 5, columns = 5 }) {
  return Array.from({ length: rows }, (_, row) => (
    <tr key={row} aria-hidden="true">
      {Array.from({ length: columns }, (_, column) => (
        <td key={column}>
          <Skeleton width={column ? "72%" : "88%"} />
        </td>
      ))}
    </tr>
  ));
}
/** Placeholder for a complete table. */
export function SkeletonTable({ rows = 5, columns = 5 }) {
  return (
    <div className="db-skeleton-table" aria-hidden="true">
      <table>
        <thead>
          <tr>
            {Array.from({ length: columns }, (_, index) => (
              <th key={index}>
                <Skeleton width="60%" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <SkeletonRows rows={rows} columns={columns} />
        </tbody>
      </table>
    </div>
  );
}
/** Placeholder for a chart card. */
export function SkeletonChart() {
  return (
    <div className="db-skeleton-card">
      <Skeleton width="44%" />
      <div className="db-skeleton-chart">
        {[35, 58, 42, 76, 64, 90, 72, 82].map((height, index) => (
          <Skeleton key={index} height={`${height}%`} />
        ))}
      </div>
    </div>
  );
}
/** Placeholder for a profile or settings form. */
export function SkeletonForm() {
  return (
    <div className="db-skeleton-card">
      <div className="db-skeleton-identity">
        <Skeleton
          shape="circle"
          width="var(--space-12)"
          height="var(--space-12)"
        />
        <SkeletonText lines={2} />
      </div>
      <div className="db-skeleton-fields">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index}>
            <Skeleton width="40%" />
            <Skeleton height="var(--space-10)" />
          </div>
        ))}
      </div>
    </div>
  );
}
/** Placeholder for a chat conversation. */
export function SkeletonChat() {
  return (
    <div className="db-skeleton-chat">
      {["75%", "55%", "82%"].map((width, index) => (
        <div key={index} style={{ width }}>
          <SkeletonText lines={index === 1 ? 1 : 2} />
        </div>
      ))}
    </div>
  );
}
/** Full-page placeholder chosen by `variant` (list, table, form, chat, etc.). */
export function SkeletonPage({
  variant = "list",
  count = 3,
  rows = 5,
  columns = 5,
}) {
  if (variant === "chat") return <SkeletonChat />;
  if (variant === "table")
    return <SkeletonTable rows={rows} columns={columns} />;
  if (variant === "form") return <SkeletonForm />;
  if (variant === "dashboard")
    return (
      <>
        <div className="db-skeleton-stats">
          {Array.from({ length: 6 }, (_, index) => (
            <SkeletonCard key={index} />
          ))}
        </div>
        <div className="db-skeleton-grid">
          <SkeletonChart />
          <SkeletonChart />
        </div>
        <SkeletonTable columns={columns} rows={3} />
      </>
    );
  if (variant === "detail" || variant === "wallet")
    return (
      <>
        <div className="db-skeleton-card">
          <Skeleton width="40%" height="var(--space-8)" />
          <SkeletonText />
        </div>
        <SkeletonTable rows={3} columns={3} />
      </>
    );
  if (variant === "calendar")
    return (
      <div className="db-skeleton-calendar">
        {Array.from({ length: 14 }, (_, index) => (
          <Skeleton key={index} height="var(--space-12)" />
        ))}
      </div>
    );
  return (
    <div
      className={`db-skeleton-grid ${variant === "cards" || variant === "menu" ? "has-cards" : "is-list"}`}
    >
      {Array.from({ length: count }, (_, index) => (
        <SkeletonCard
          key={index}
          image={variant === "cards" || variant === "menu"}
        />
      ))}
    </div>
  );
}
