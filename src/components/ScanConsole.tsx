type ConsoleLine = {
  time: string;
  message: string;
};

type Props = {
  lines: ConsoleLine[];
};

export function ScanConsole({ lines }: Props) {
  return (
    <div className="console-lines mono">
      {lines.map((line) => (
        <div className="console-line" key={`${line.time}-${line.message}`}>
          <span className="console-time">{line.time}</span>
          <span>{line.message}</span>
        </div>
      ))}
    </div>
  );
}
