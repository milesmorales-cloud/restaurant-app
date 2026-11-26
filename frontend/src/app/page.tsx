import Link from "next/link";

export default function Home() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh] gap-8 p-6 text-center">
      <h1 className="font-display text-6xl md:text-8xl font-medium">Refined Dining.</h1>
      <p className="max-w-prose text-lg text-[#78716C]">
        Experience the intersection of seasonal produce and culinary artistry in a space designed for conversation.
      </p>
      <div className="flex gap-4">
        <Link href="/menu" className="px-8 py-3 bg-[#1C1917] text-white uppercase text-xs tracking-widest hover:bg-[#B45309] transition">
          View Menu
        </Link>
        <Link href="/reserve" className="px-8 py-3 border border-[#1C1917] uppercase text-xs tracking-widest hover:bg-[#E5E5E5] transition">
          Book Table
        </Link>
      </div>
    </div>
  );
}
