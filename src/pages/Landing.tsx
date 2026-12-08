import { Navbar } from '../components/Navbar'
import { Hero } from '../components/Hero'
import { Devices } from '../components/Devices'
import { Contrast, Features } from '../components/Features'
import { Closing, Footer, HowItWorks, TrackRecord } from '../components/Sections'

export default function Landing() {
  return (
    <>
      <Navbar />
      <main className="overflow-x-clip">
        <Hero />
        <Devices />
        <Features />
        <Contrast />
        <TrackRecord />
        <HowItWorks />
        <Closing />
      </main>
      <Footer />
    </>
  )
}
