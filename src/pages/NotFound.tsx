import { Link, useLocation } from "react-router-dom";
import { useEffect } from "react";

const NotFound = () => {
  const location = useLocation();

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
  }, [location.pathname]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="w-full max-w-sm">
        <p className="text-sm font-medium text-muted-foreground tabular-nums">404</p>
        <h1 className="mt-1 text-2xl font-semibold text-foreground">Page not found</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          The address may be mistyped, or the page has moved.
        </p>
        {/* Through the router, so it respects the /flyby/ base on github.io and
            sends signed-in people to the dashboard, others to the landing page. */}
        <Link
          to="/"
          className="mt-5 inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
        >
          Go to Flyby
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
