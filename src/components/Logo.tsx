import Image from "next/image";

interface LogoProps {
  className?: string;
}

export function Logo({ className = "h-9 w-auto" }: LogoProps) {
  return (
    <Image
      src="/images/popy-logo.png"
      alt="Popy Sucos"
      width={176}
      height={88}
      className={className}
    />
  );
}
