import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import { BrandLogo } from "../../components/common/BrandLogo";
import { PublicLayout } from "../../components/layout/PublicLayout";

export function NotFoundPage() {
  return (
    <PublicLayout>
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <div className="flex justify-center mb-6">
          <BrandLogo size="xl" showText={false} to="/" />
        </div>
        <div className="font-display text-6xl font-bold text-gold-500">404</div>
        <h1 className="text-2xl font-bold mt-3">Page Not Found</h1>
        <p className="text-sm text-zinc-600 dark:text-stone-400 mt-2">
          The page you are looking for does not exist or has been moved.
        </p>
        <Link to="/" className="gyan-btn-gold mt-6 inline-flex">
          <ArrowLeft className="h-4 w-4" />
          Back to Home
        </Link>
      </div>
    </PublicLayout>
  );
}
