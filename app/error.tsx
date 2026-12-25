'use client';
import { ErrorNote, Header, PrimaryButton } from '@/components/ui';

export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <main className="flex flex-col">
      <Header title="Tiền tiêu hôm nay" back="/" />
      <div className="flex flex-col gap-3 p-4">
        <ErrorNote message="Màn hình này đang gặp lỗi. Các khoản đã ghi không bị ảnh hưởng." />
        {error.digest && <p className="text-desc text-hint">Mã lỗi {error.digest}</p>}
        <PrimaryButton onClick={reset}>Thử lại</PrimaryButton>
      </div>
    </main>
  );
}
