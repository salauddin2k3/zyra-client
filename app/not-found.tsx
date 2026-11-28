import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 py-16 text-center">
      <div className="w-24 h-24 bg-emerald-50 rounded-2xl flex items-center justify-center text-[#0E8A44] mb-6 shadow-sm border border-emerald-100">
        <svg className="w-12 h-12" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      </div>
      <span className="text-xs font-bold uppercase tracking-wider text-[#0E8A44] bg-emerald-50 px-3 py-1 rounded-full mb-3 border border-emerald-200">
        404 — পেজ পাওয়া যায়নি
      </span>
      <h1 className="text-2xl sm:text-4xl font-extrabold text-gray-900 mb-3 tracking-tight">
        অনুরোধকৃত পেজটি বিদ্যমান নেই
      </h1>
      <p className="text-gray-500 max-w-md mb-8 text-sm sm:text-base leading-relaxed">
        আপনি যে পণ্য বা পেজটি খুঁজছেন তা সম্ভবত মুছে ফেলা হয়েছে, নাম পরিবর্তন করা হয়েছে অথবা বর্তমানে উপলব্ধ নেই।
      </p>
      <div className="flex flex-wrap items-center justify-center gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 px-6 py-3 bg-[#0E8A44] hover:bg-[#0b6e36] text-white text-sm font-semibold rounded-xl shadow-md transition-all duration-200"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" />
          </svg>
          হোমপেজে ফিরে যান
        </Link>
        <Link
          href="/all-products"
          className="inline-flex items-center gap-2 px-6 py-3 bg-white hover:bg-gray-50 text-gray-700 text-sm font-semibold rounded-xl border border-gray-200 shadow-sm transition-all duration-200"
        >
          <svg className="w-4 h-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
          </svg>
          সকল পণ্য দেখুন
        </Link>
      </div>
    </div>
  );
}
