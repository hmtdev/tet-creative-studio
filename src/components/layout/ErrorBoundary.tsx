import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '../ui/button';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

function formatFriendlyError(error: Error): string {
  try {
    const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
    if (parsed?.error) {
      if (parsed.error.toLowerCase().includes('quota exceeded')) {
        return 'Hệ thống tạm thời vượt giới hạn truy cập trong ngày. Vui lòng thử lại vào ngày mai.';
      }
      if (parsed.error.toLowerCase().includes('insufficient permissions')) {
        return 'Bạn không có quyền thực hiện thao tác dữ liệu này. Hãy thử tải lại trang.';
      }
      return parsed.error;
    }
  } catch {
    // Plain error message
  }
  return error.message || 'Đã xảy ra lỗi không mong muốn.';
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: formatFriendlyError(error) };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('App ErrorBoundary caught:', error, info.componentStack);
  }

  private handleReset = () => {
    this.setState({ hasError: false, message: '' });
    window.location.hash = '#/';
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#FFFBF4] px-4 py-12 text-[#2B211E]">
          <div className="w-full max-w-md rounded-2xl border border-[#F0DCC7] bg-white p-6 text-center shadow-lg">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FFEBE5] text-[#D92D32]">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="mt-4 font-cute text-xl font-bold">Có lỗi xảy ra</h1>
            <p className="mt-2 text-sm leading-relaxed text-[#6E5D55]">{this.state.message}</p>
            <div className="mt-6 flex justify-center">
              <Button onClick={this.handleReset}>
                <RotateCcw className="h-4 w-4" />
                Tải lại ứng dụng
              </Button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
