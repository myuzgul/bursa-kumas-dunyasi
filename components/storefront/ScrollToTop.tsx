'use client';

import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

/** Sayfa biraz aşağı kaydırılınca sağ altta çıkan "yukarı çık" düğmesi */
export function ScrollToTop() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const onScroll = () => setShow(window.scrollY > 600);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <button
      type="button"
      aria-label="Sayfanın başına dön"
      title="Yukarı çık"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className={`fixed right-4 bottom-5 sm:right-6 sm:bottom-6 [.kd-on_&]:bottom-20 sm:[.kd-on_&]:bottom-[5.5rem] z-[90] w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-[#801030] hover:bg-[#6a0d28] text-white shadow-lg shadow-black/20 flex items-center justify-center transition-all duration-300 ${
        show ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4 pointer-events-none'
      }`}
    >
      <ArrowUp className="w-5 h-5" />
    </button>
  );
}
