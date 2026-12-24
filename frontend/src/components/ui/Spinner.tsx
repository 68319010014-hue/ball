export function Spinner({ fullScreen = false }: { fullScreen?: boolean }) {
  const spinner = (
    <span
      className="loading loading-spinner loading-lg text-primary"
      role="status"
      aria-label="กำลังโหลด"
    />
  );
  return fullScreen ? (
    <div className="flex min-h-screen items-center justify-center">{spinner}</div>
  ) : (
    <div className="flex justify-center py-12">{spinner}</div>
  );
}
