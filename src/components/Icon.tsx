interface IconProps {
  name: string;
  className?: string;
  filled?: boolean;
  ariaHidden?: boolean;
}

export function Icon({ name, className = 'text-[20px]', filled = false, ariaHidden = true }: IconProps) {
  return (
    <span
      className={`material-symbols-outlined ${filled ? 'material-symbols-filled' : ''} ${className}`}
      aria-hidden={ariaHidden}
    >
      {name}
    </span>
  );
}
