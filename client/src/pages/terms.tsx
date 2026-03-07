import { Link } from "wouter";
import { Scroll, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Terms() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-3xl mx-auto px-6 py-12">
        <div className="mb-8">
          <Link href="/auth">
            <Button variant="ghost" size="sm" className="mb-6 gap-2 text-muted-foreground hover:text-foreground">
              <ArrowLeft className="h-4 w-4" />
              Back
            </Button>
          </Link>
          <div className="flex items-center gap-3 mb-2">
            <Scroll className="h-6 w-6 text-primary" />
            <h1 className="text-3xl font-bold tracking-tight">Terms of Service</h1>
          </div>
          <p className="text-muted-foreground text-sm">Last updated: March 2026</p>
        </div>

        <div className="prose prose-invert max-w-none space-y-8 text-sm leading-relaxed text-muted-foreground">

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">1. Acceptance of Terms</h2>
            <p>
              By creating an account or using Session Chronicle (the "Service"), you agree to be bound by these Terms of
              Service ("Terms"). If you do not agree to these Terms, do not use the Service. We may update these Terms
              at any time; continued use of the Service after changes constitutes acceptance of the new Terms.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">2. Description of Service</h2>
            <p>
              Session Chronicle is a subscription-based web application that transcribes tabletop roleplaying game (TTRPG)
              session recordings and generates AI-powered session notes. The Service includes audio/video file upload,
              transcription powered by OpenAI Whisper, note generation via large language models, and document export
              functionality.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">3. Eligibility</h2>
            <p>
              You must be at least 13 years old to use the Service. By using the Service, you represent that you meet
              this age requirement and that all information you provide is accurate and complete. Users under 18 must have
              parental or guardian consent.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">4. Account Registration</h2>
            <p>
              You are responsible for maintaining the confidentiality of your account credentials and for all activity
              that occurs under your account. You agree to notify us immediately of any unauthorized access. We reserve
              the right to suspend or terminate accounts that violate these Terms.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">5. Subscriptions and Billing</h2>
            <p>
              The Service is offered on a subscription basis. By subscribing, you authorize us to charge the applicable
              fees to your payment method on a recurring basis. Subscriptions automatically renew unless cancelled before
              the renewal date. Monthly plans include a 14-day free trial for new subscribers. Annual plans are billed
              upfront. All fees are non-refundable except as required by law.
            </p>
            <p className="mt-2">
              You may cancel your subscription at any time through your Account page. Cancellation takes effect at the
              end of the current billing period; you retain access until that date.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">6. Acceptable Use</h2>
            <p>You agree not to use the Service to:</p>
            <ul className="list-disc pl-6 mt-2 space-y-1">
              <li>Upload content you do not have the right to share or transcribe</li>
              <li>Upload recordings containing non-consenting parties without their knowledge</li>
              <li>Generate content that is hateful, harassing, or violates any applicable law</li>
              <li>Attempt to circumvent subscription restrictions or access controls</li>
              <li>Reverse-engineer, scrape, or interfere with the Service's infrastructure</li>
              <li>Use the Service for any commercial resale purpose without written permission</li>
            </ul>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">7. Your Content</h2>
            <p>
              You retain ownership of all recordings, transcriptions, and notes generated through the Service ("Your
              Content"). By uploading content, you grant us a limited, non-exclusive license to process that content
              solely for the purpose of providing the Service to you. We do not use your session recordings or notes to
              train AI models. Your Content is processed and then deleted from our servers upon your request or account
              deletion.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">8. Privacy and Cookies</h2>
            <p>
              We collect account information (name, email), usage data, and session authentication cookies necessary to
              operate the Service. We do not sell your personal data to third parties. We use third-party services
              including Stripe (payments) and OpenAI/Anthropic (AI processing). By using the Service, you consent to
              the use of cookies required for authentication and core functionality.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">9. Intellectual Property</h2>
            <p>
              The Session Chronicle name, logo, interface, and underlying software are owned by us and protected by
              intellectual property laws. You may not copy, modify, or distribute any part of the Service without our
              express written consent. AI-generated notes are provided to you for personal use; we make no copyright
              claims over them.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">10. Disclaimer of Warranties</h2>
            <p>
              The Service is provided "as is" without warranties of any kind, express or implied. We do not guarantee
              that transcriptions or AI-generated notes will be accurate, complete, or error-free. AI outputs may
              contain inaccuracies and should be reviewed before reliance. We do not warrant that the Service will be
              uninterrupted or free from errors.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">11. Limitation of Liability</h2>
            <p>
              To the maximum extent permitted by law, we shall not be liable for any indirect, incidental, special,
              consequential, or punitive damages arising from your use of the Service, including loss of data or
              revenue. Our total liability shall not exceed the amount you paid us in the twelve months preceding the
              claim.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">12. Termination</h2>
            <p>
              We reserve the right to suspend or terminate your access to the Service at any time for violations of
              these Terms or for any other reason at our sole discretion. Upon termination, your right to use the
              Service ceases immediately. Provisions that by their nature should survive termination will do so.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">13. Governing Law</h2>
            <p>
              These Terms shall be governed by and construed in accordance with applicable law. Any disputes arising
              from these Terms or your use of the Service shall be resolved through binding arbitration or in the courts
              of the applicable jurisdiction, as required by law.
            </p>
          </section>

          <section>
            <h2 className="text-lg font-semibold text-foreground mb-3">14. Contact</h2>
            <p>
              If you have questions about these Terms, please contact us through the account page or by using the
              support options available within the Service.
            </p>
          </section>

        </div>

        <div className="mt-12 pt-8 border-t border-border text-center">
          <Link href="/auth">
            <Button variant="outline" className="gap-2">
              <ArrowLeft className="h-4 w-4" />
              Return to Sign Up
            </Button>
          </Link>
        </div>
      </div>
    </div>
  );
}
