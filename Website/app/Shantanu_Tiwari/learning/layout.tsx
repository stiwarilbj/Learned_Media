import type { ReactNode } from "react";
import Script from "next/script";
import "./project-lab.css";

const projectLabUrl = "https://stiwarilbj.github.io/Shantanu_Tiwari/";

export default function LearningLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div className="project-lab-learning">
      <header data-site-navbar data-project-lab-embed>
        <a className="project-lab-fallback" href={projectLabUrl}>Project Lab</a>
      </header>
      <Script
        src={`${projectLabUrl}navbar/embed.js`}
        type="module"
        crossOrigin="anonymous"
        strategy="afterInteractive"
      />
      {children}
    </div>
  );
}
