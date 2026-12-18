import React from "react";
import Hero from "../components/Hero";
import SEO from "../components/SEO";

const HomePage: React.FC = () => {
  const pageTitle = "OrdinaryCoder | Custom Web, SaaS, Shopify & AI Agent Developer in Surat";
  const pageDescription =
    "OrdinaryCoder (Mithlesh Vishwakarma) offers custom web development, SaaS product development, Shopify store setup, AI agents, business dashboards, and Android app development in Surat, Gujarat, India.";
  const canonicalUrl = "https://ordinarycoder.com/";

  const homepageSchema = [
    {
      "@context": "https://schema.org",
      "@type": "Person",
      "@id": "https://ordinarycoder.com/#person",
      "name": "Mithlesh Vishwakarma",
      "alternateName": "OrdinaryCoder",
      "url": canonicalUrl,
      "jobTitle": "Full Stack & AI Developer",
      "address": {
        "@type": "PostalAddress",
        "addressLocality": "Surat",
        "addressRegion": "Gujarat",
        "addressCountry": "India"
      },
      "sameAs": [
        "https://x.com/Mithles08742315",
        "https://github.com/mithlesh-vishwakarma",
        "https://www.linkedin.com/in/mithlesh-vishwakarma-9a7b54235/",
        "https://www.instagram.com/_ordinary_coder_/"
      ]
    },
    {
      "@context": "https://schema.org",
      "@type": "ProfessionalService",
      "@id": "https://ordinarycoder.com/#organization",
      "name": "OrdinaryCoder",
      "url": canonicalUrl,
      "logo": "https://ordinarycoder.com/og-image.jpg",
      "image": "https://ordinarycoder.com/og-image.jpg",
      "founder": {
        "@type": "Person",
        "name": "Mithlesh Vishwakarma"
      },
      "address": {
        "@type": "PostalAddress",
        "addressLocality": "Surat",
        "addressRegion": "Gujarat",
        "addressCountry": "India"
      },
      "priceRange": "$$",
      "description": pageDescription
    }
  ];

  return (
    <div className="min-h-screen text-white font-roboto relative overflow-x-hidden">
      <SEO
        title={pageTitle}
        description={pageDescription}
        canonicalUrl={canonicalUrl}
        schema={homepageSchema}
      />

      {/* Hero Section */}
      <Hero />
    </div>
  );
};

export default HomePage;
