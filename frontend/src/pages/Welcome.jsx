import { useNavigate } from 'react-router-dom'
import './Welcome.css'

function Welcome() {
  const navigate = useNavigate()

  return (
    <main className="welcome-page">
      <nav className="welcome-navbar">
        <div className="welcome-brand">
          <span>🚚</span>
          <h2>FleetFlow</h2>
        </div>

        <button
          className="welcome-nav-login"
          onClick={() => navigate('/login')}
        >
          Log In
        </button>
      </nav>

      <section className="welcome-content">
        <div className="welcome-text">
          <span className="welcome-tag">
            SMART FLEET MANAGEMENT PLATFORM
          </span>

          <h1>
            Move Smarter.
            <br />
            <span>Manage Better.</span>
          </h1>

          <p>
            Take control of your fleet operations with intelligent
            vehicle management, driver coordination, shipment
            tracking and route optimization.
          </p>

          <div className="welcome-buttons">
            <button
              className="welcome-signup-button"
              onClick={() => navigate('/signup')}
            >
              Get Started <span>→</span>
            </button>

            <button
              className="welcome-login-button"
              onClick={() => navigate('/login')}
            >
              Log In
            </button>
          </div>

          <div className="welcome-footer-text">
            Already have an account?{' '}
            <button onClick={() => navigate('/login')}>
              Sign in here
            </button>
          </div>
        </div>
      </section>

      <footer className="welcome-bottom">
        FleetFlow © 2026 | Fleet Management & Logistics Platform
      </footer>
    </main>
  )
}

export default Welcome