import { Link } from 'react-router';

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
      <p className="text-6xl font-bold text-primary">404</p>
      <p className="text-lg">ไม่พบหน้านี้</p>
      <Link to="/" className="btn btn-primary">
        กลับหน้าแรก
      </Link>
    </div>
  );
}
