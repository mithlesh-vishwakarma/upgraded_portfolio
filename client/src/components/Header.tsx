import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Menu, X, ChevronDown } from 'lucide-react';
import { Link } from 'react-router-dom';
import GlitchText from './GlitchText';

interface MenuItem {
  label: string;
  href: string;
  target?: string;
  hidden?: boolean;
  side?: 'left' | 'right';
  children?: { label: string; href: string }[];
}

const MotionLink = motion.create(Link);

const Header: React.FC = () => {
  const serviceItems = [
    { label: 'WordPress Development', href: '/wordpress-development' },
    { label: 'Shopify Store Development', href: '/shopify-development' },
    { label: 'E-Commerce Development', href: '/ecommerce-development' },
    { label: 'Custom Web Development', href: '/web-development' },
    { label: 'SaaS Product Development', href: '/saas-development' },
    { label: 'AI Agent Development', href: '/ai-agent-development' },
    { label: 'Custom Web Applications', href: '/web-app-development' },
    { label: 'Android App Development', href: '/android-app-development' },
  ];

  const menuItems: MenuItem[] = [
    { label: 'Services', href: '/web-development', hidden: true, children: serviceItems },
    { label: 'About', href: '/about', side: 'left' },
    { label: 'Projects', href: '/projects', side: 'left' },
    { label: 'Articles', href: '/articles', hidden: true },
    { label: 'Contact', href: '/contact', side: 'right' },
    { label: 'Notes', href: 'https://learn.ordinarycoder.com/', target: '_blank', side: 'right' },
  ];

  const visibleMenuItems = menuItems.filter((item) => !item.hidden);
  const leftMenuItems = visibleMenuItems.filter((item) => item.side === 'left');
  const rightMenuItems = visibleMenuItems.filter((item) => item.side === 'right');

  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [isServicesOpen, setIsServicesOpen] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 1024);
      if (window.innerWidth >= 1024) {
        setIsMenuOpen(false);
      }
    };

    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  const renderDesktopItem = (item: MenuItem, index: number) => {
    if (item.children) {
      return (
        <div
          key={index}
          className="relative"
          onMouseEnter={() => setIsServicesOpen(true)}
          onMouseLeave={() => setIsServicesOpen(false)}
        >
          <button
            className="px-4 py-2 rounded-full text-white hover:bg-yellow-500 hover:text-gray-900 transition-colors duration-300 flex items-center gap-1 font-medium text-sm"
            onClick={() => setIsServicesOpen(!isServicesOpen)}
          >
            {item.label} <ChevronDown className="w-4 h-4" />
          </button>
          <AnimatePresence>
            {isServicesOpen && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                transition={{ duration: 0.2 }}
                className="absolute left-0 top-full mt-1 w-64 bg-gray-900 border border-white/10 rounded-2xl shadow-2xl overflow-hidden py-2 z-50"
              >
                {item.children.map((sub, sIdx) => (
                  <Link
                    key={sIdx}
                    to={sub.href}
                    className="block px-4 py-2.5 text-xs font-medium text-gray-200 hover:bg-yellow-500 hover:text-gray-900 transition-colors"
                    onClick={() => setIsServicesOpen(false)}
                  >
                    {sub.label}
                  </Link>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      );
    }

    return (
      <Link
        key={index}
        to={item.href}
        target={item.target}
        rel={item.target === '_blank' ? 'noopener noreferrer' : undefined}
        className="px-4 py-2 rounded-full text-white hover:bg-yellow-500 hover:text-gray-900 transition-colors duration-300 font-medium text-sm"
      >
        {item.label}
      </Link>
    );
  };

  return (
    <header className="fixed w-full top-0 left-0 z-50 bg-gray-900 shadow-[0_4px_15px_#6b5815]">
      <div className="container mx-auto px-4 lg:px-16 py-4 flex items-center justify-between lg:grid lg:grid-cols-[1fr_auto_1fr] lg:items-center lg:gap-8">
        {/* Left Desktop Navigation Menu (About & Projects) */}
        {!isMobile && (
          <motion.nav
            className="hidden lg:flex items-center justify-end space-x-4"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.3 }}
          >
            {leftMenuItems.map(renderDesktopItem)}
          </motion.nav>
        )}

        {/* Center Logo Section */}
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="flex-shrink-0 lg:justify-self-center"
        >
          <MotionLink
            to="/"
            className="flex flex-col items-center hover:opacity-80 transition-opacity"
            aria-label="OrdinaryCoder Homepage"
          >
            <GlitchText
              speed={1}
              enableShadows={true}
              enableOnHover={true}
              className="text-white font-merienda text-base sm:text-lg md:text-xl lg:text-2xl leading-none text-center"
            >
              {"< OrdinaryCoder />"}
            </GlitchText>
            <div className="logo-subtitle flex justify-center text-gray-400 mt-1 lg:-mt-1 leading-none font-merienda sm:text-[7px] md:text-[9px] lg:text-[10px]">
              <span className="mr-[30px]">Vishwakarma</span>
              <span>Mithlesh</span>
            </div>
          </MotionLink>
        </motion.div>

        {/* Hamburger Menu Button (Mobile) */}
        {isMobile && (
          <motion.button
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            className="lg:hidden text-white p-2 hover:text-yellow-500 transition-colors"
            aria-label="Toggle Navigation Menu"
            whileTap={{ scale: 0.95 }}
          >
            {isMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </motion.button>
        )}

        {/* Right Desktop Navigation Menu (Contact & Notes) */}
        {!isMobile && (
          <motion.nav
            className="hidden lg:flex items-center justify-start space-x-4"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.3 }}
          >
            {rightMenuItems.map(renderDesktopItem)}
          </motion.nav>
        )}

        {/* Mobile Navigation Menu */}
        <AnimatePresence>
          {isMobile && isMenuOpen && (
            <motion.div
              className="absolute top-full left-0 w-full bg-gray-900 shadow-lg border-t border-white/10"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <nav className="container mx-auto py-4 px-4 space-y-1">
                {visibleMenuItems.map((item, index) => {
                  if (item.children) {
                    return (
                      <motion.div
                        key={index}
                        className="space-y-1"
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: index * 0.05 }}
                      >
                        <button
                          onClick={() => setIsServicesOpen(!isServicesOpen)}
                          className="w-full flex items-center justify-center gap-2 py-2.5 px-4 text-white hover:bg-yellow-500 hover:text-gray-900 rounded-full transition-colors font-medium"
                        >
                          <span>{item.label}</span>
                          <ChevronDown className={`w-4 h-4 transform transition-transform duration-200 ${isServicesOpen ? 'rotate-180' : ''}`} />
                        </button>
                        {isServicesOpen && (
                          <div className="flex flex-col items-center space-y-1 py-1">
                            {item.children.map((sub, sIdx) => (
                              <Link
                                key={sIdx}
                                to={sub.href}
                                className="block w-full text-center py-2 px-4 text-xs text-gray-300 hover:text-yellow-400 hover:bg-white/5 rounded-full transition-colors"
                                onClick={() => {
                                  setIsServicesOpen(false);
                                  setIsMenuOpen(false);
                                }}
                              >
                                {sub.label}
                              </Link>
                            ))}
                          </div>
                        )}
                      </motion.div>
                    );
                  }
                  return (
                    <MotionLink
                      key={index}
                      to={item.href}
                      target={item.target}
                      rel={item.target === '_blank' ? 'noopener noreferrer' : undefined}
                      className="flex items-center justify-center py-2.5 px-4 text-white hover:bg-yellow-500 hover:text-gray-900 rounded-full transition-colors"
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: index * 0.05 }}
                      onClick={() => setIsMenuOpen(false)}
                    >
                      <span className="font-medium">{item.label}</span>
                    </MotionLink>
                  );
                })}
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </header>
  );
};

export default Header;
