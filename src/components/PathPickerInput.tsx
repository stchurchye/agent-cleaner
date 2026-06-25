import { open } from '@tauri-apps/plugin-dialog';

type Props = {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
};

export function PathPickerInput({ value, onChange, placeholder, required }: Props) {
  const pick = async () => {
    try {
      const selected = await open({ directory: true, multiple: false });
      if (typeof selected === 'string') {
        onChange(selected);
      }
    } catch {
      // 用户取消或非 Tauri 环境，忽略
    }
  };

  return (
    <div className="path-picker">
      <input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        required={required}
      />
      <button type="button" className="command-button command-secondary path-picker-button" onClick={pick}>
        选择
      </button>
    </div>
  );
}
