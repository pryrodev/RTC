import Image from "next/image";

type RtcBrandMarkProps = {
  className?: string;
  size: 32 | 40;
  alt?: string;
};

export function RtcBrandMark({ className = "", size, alt = "" }: RtcBrandMarkProps) {
  return (
    <Image
      alt={alt}
      aria-hidden={alt ? undefined : true}
      className={className}
      height={size}
      src="/icons/rtc-192.png"
      width={size}
    />
  );
}
