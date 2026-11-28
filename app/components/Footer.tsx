import Link from 'next/link';

export default function Footer() {
  return (
    <footer className="flq-footer">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
        {/* Main Multi-Column Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 mb-11">
          {/* Column 1: Brand & Social */}
          <div className="flq-footer-brand-col">
            <Link href="/" className="flq-footer-logo-link">
              <div className="flq-footer-logo-box">
                <img
                  src="/logo2.png"
                  alt="Zyra Demo Store"
                  className="flq-footer-logo-img"
                />
              </div>
              <span className="flq-footer-brand-name">Zyra Demo Store</span>
            </Link>
            <p className="flq-footer-desc">
              Your trusted online shopping destination in Bangladesh. Dedicated to delivering 100% authentic, premium products with genuine care right to your doorstep.
            </p>
            {/* Social Icons */}
            <div className="flq-footer-socials">
              {/* WhatsApp */}
              <a
                href="https://wa.me/8801700000000"
                target="_blank"
                rel="noopener noreferrer"
                className="flq-social-btn"
                aria-label="WhatsApp"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91C2.13 13.66 2.59 15.36 3.45 16.86L2.05 22L7.3 20.62C8.75 21.41 10.38 21.83 12.04 21.83C17.5 21.83 21.95 17.38 21.95 11.92C21.95 9.27 20.92 6.78 19.05 4.91C17.18 3.04 14.69 2 12.04 2M12.05 3.67C14.25 3.67 16.31 4.53 17.87 6.09C19.42 7.65 20.28 9.72 20.28 11.92C20.28 16.46 16.58 20.15 12.04 20.15C10.56 20.15 9.11 19.76 7.85 19L7.55 18.83L4.43 19.65L5.26 16.61L5.06 16.29C4.24 15 3.8 13.47 3.8 11.91C3.81 7.37 7.5 3.67 12.05 3.67M9.11 7.44C8.95 7.44 8.7 7.5 8.5 7.72C8.28 7.94 7.68 8.5 7.68 9.67C7.68 10.83 8.53 11.95 8.65 12.11C8.77 12.27 10.3 14.63 12.65 15.65C13.21 15.89 13.64 16.03 13.98 16.14C14.54 16.32 15.05 16.29 15.46 16.23C15.91 16.16 16.85 15.66 17.05 15.11C17.25 14.56 17.25 14.08 17.19 13.98C17.13 13.88 16.97 13.83 16.71 13.7C16.46 13.57 15.22 12.96 15 12.87C14.77 12.78 14.61 12.74 14.45 12.98C14.28 13.22 13.8 13.8 13.66 13.97C13.52 14.13 13.37 14.15 13.12 14.03C12.87 13.9 11.82 13.56 10.58 12.45C9.61 11.59 8.96 10.53 8.83 10.31C8.71 10.08 8.81 9.96 8.94 9.83C9.05 9.72 9.19 9.54 9.32 9.39C9.45 9.23 9.5 9.12 9.58 8.96C9.66 8.8 9.62 8.66 9.56 8.54C9.5 8.42 9.02 7.23 8.81 6.74C8.61 6.27 8.41 6.33 8.26 6.32C8.12 6.32 7.96 6.32 7.8 6.32L9.11 7.44Z"/>
                </svg>
              </a>
              {/* Facebook */}
              <a
                href="https://facebook.com"
                target="_blank"
                rel="noopener noreferrer"
                className="flq-social-btn"
                aria-label="Facebook"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.84 3.44 8.87 8 9.8V15H8v-3h2V9.5C10 7.57 11.57 6 13.5 6H16v3h-2c-.55 0-1 .45-1 1v2h3v3h-3v6.95C18.05 21.45 22 17.19 22 12z" />
                </svg>
              </a>
              {/* Instagram */}
              <a
                href="https://instagram.com"
                target="_blank"
                rel="noopener noreferrer"
                className="flq-social-btn"
                aria-label="Instagram"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
                </svg>
              </a>
              {/* YouTube */}
              <a
                href="https://youtube.com"
                target="_blank"
                rel="noopener noreferrer"
                className="flq-social-btn"
                aria-label="YouTube"
              >
                <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
                </svg>
              </a>
            </div>
          </div>

          {/* Column 2: Quick Links */}
          <div className="flq-footer-col">
            <h4 className="flq-footer-col-title">Quick Links</h4>
            <ul className="flq-footer-list">
              <li><Link href="/" className="flq-footer-link">Home</Link></li>
              <li><Link href="/all-products" className="flq-footer-link">All Products</Link></li>
              <li><Link href="/combos" className="flq-footer-link">Combo Offers</Link></li>
              <li><Link href="/track" className="flq-footer-link">Track Order</Link></li>
            </ul>
          </div>

          {/* Column 3: Customer Support */}
          <div className="flq-footer-col">
            <h4 className="flq-footer-col-title">Customer Support</h4>
            <ul className="flq-footer-list">
              <li><Link href="/returns" className="flq-footer-link">Return & Refund Policy</Link></li>
              <li><Link href="/privacy" className="flq-footer-link">Privacy Policy</Link></li>
              <li><Link href="/terms" className="flq-footer-link">Terms & Conditions</Link></li>
              <li><Link href="/track" className="flq-footer-link">Order Status</Link></li>
            </ul>
          </div>

          {/* Column 4: Contact Info & Location */}
          <div className="flq-footer-col">
            <h4 className="flq-footer-col-title">Contact Us</h4>
            <div className="flq-footer-contact">
              <div className="flq-contact-line">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0E8A44" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flq-contact-icon">
                  <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                <span>Chowk bazar, Dhaka 1211, Bangladesh</span>
              </div>
              <div className="flq-contact-line">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0E8A44" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flq-contact-icon">
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                </svg>
                <a href="tel:+8801700000000" className="flq-footer-link">+8801700000000</a>
              </div>
              <div className="flq-contact-line">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0E8A44" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flq-contact-icon">
                  <rect width="20" height="16" x="2" y="4" rx="2" />
                  <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                </svg>
                <a href="mailto:info@example.com" className="flq-footer-link">info@example.com</a>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Subtle Wavy SVG Divider Curve */}
      <div className="flq-footer-wave-wrap" aria-hidden="true">
        <svg
          viewBox="0 0 1440 90"
          preserveAspectRatio="none"
          className="flq-footer-wave-svg"
        >
          <path
            d="M0,32 C240,65 480,10 720,45 C960,80 1200,20 1440,48 L1440,90 L0,90 Z"
            fill="#EAECEF"
          />
        </svg>
      </div>

      {/* Matching Soft Gray Copyright Bottom Strip */}
      <div className="flq-footer-bottom-strip">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
          <p className="flq-copyright-text">
            Copyright © {new Date().getFullYear()} Zyra Demo Store — All Rights Reserved | Authentic & Pure Quality
          </p>
        </div>
      </div>

      <style>{`
        .flq-footer {
          background: linear-gradient(180deg, #F3FAF6 0%, #E6F4EC 100%);
          color: #555555;
          padding: 56px 0 0;
          margin-top: auto;
          border-top: 1px solid #D7EDE0;
          position: relative;
        }
        .flq-footer-logo-link {
          display: inline-flex;
          align-items: center;
          gap: 12px;
          text-decoration: none;
          margin-bottom: 16px;
        }
        .flq-footer-logo-box {
          width: 46px;
          height: 46px;
          border-radius: 50%;
          background: #FFFFFF;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          box-shadow: 0 2px 8px rgba(14, 138, 68, 0.15);
          border: 1px solid #D7EDE0;
          flex-shrink: 0;
        }
        .flq-footer-logo-img {
          width: 100%;
          height: 100%;
          object-fit: contain;
        }
        .flq-footer-brand-name {
          font-size: 1.3rem;
          font-weight: 800;
          color: #0E8A44;
          letter-spacing: -0.02em;
        }
        .flq-footer-desc {
          font-size: 0.88rem;
          line-height: 1.65;
          margin-bottom: 20px;
          color: #555555;
          max-width: 320px;
        }
        .flq-footer-socials {
          display: flex;
          align-items: center;
          gap: 10px;
        }
        .flq-social-btn {
          width: 36px;
          height: 36px;
          border-radius: 50%;
          background: #FFFFFF;
          border: 1px solid #D7EDE0;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #0E8A44;
          text-decoration: none;
          box-shadow: 0 1px 4px rgba(0, 0, 0, 0.04);
          transition: background 0.2s, transform 0.2s, color 0.2s, border-color 0.2s;
        }
        .flq-social-btn:hover {
          background: #0E8A44;
          color: #FFFFFF;
          border-color: #0E8A44;
          transform: translateY(-2px);
        }
        .flq-footer-col-title {
          color: #1A1A1A;
          font-size: 1.05rem;
          font-weight: 800;
          margin-bottom: 18px;
          letter-spacing: -0.01em;
        }
        .flq-footer-list {
          list-style: none;
          padding: 0;
          margin: 0;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .flq-footer-link {
          color: #555555;
          text-decoration: none;
          font-size: 0.88rem;
          transition: color 0.2s, transform 0.2s;
          display: inline-block;
        }
        .flq-footer-link:hover {
          color: #0E8A44;
          transform: translateX(3px);
        }
        .flq-footer-contact {
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .flq-contact-line {
          display: flex;
          align-items: flex-start;
          gap: 10px;
          font-size: 0.88rem;
          line-height: 1.5;
          color: #555555;
        }
        .flq-contact-icon {
          flex-shrink: 0;
          margin-top: 2px;
        }
        .flq-footer-wave-wrap {
          width: 100%;
          overflow: hidden;
          line-height: 0;
          margin-top: 10px;
        }
        .flq-footer-wave-svg {
          position: relative;
          display: block;
          width: 100%;
          height: 48px;
        }
        .flq-footer-bottom-strip {
          background: #EAECEF;
          padding: 16px 0 20px;
          text-align: center;
        }
        .flq-copyright-text {
          font-size: 0.84rem;
          color: #666666;
          margin: 0;
          letter-spacing: 0.01em;
        }
        @media (max-width: 640px) {
          .flq-footer {
            padding: 40px 0 0;
          }
          .flq-footer-bottom-strip {
            padding-bottom: 84px;
          }
        }
      `}</style>
    </footer>
  );
}
