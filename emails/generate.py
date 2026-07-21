# -*- coding: utf-8 -*-
import os
from base import (render_email, eyebrow, heading, subheading, paragraph, small_muted,
                   button, secondary_link, divider, card_open, card_close, data_row,
                   line_item, code_box, alert_box, quote_box, COLORS)

OUT = os.path.dirname(os.path.abspath(__file__))

def write(folder, fname, subject, preheader, title, body, header_bg=COLORS["velvet"], footer_note=None, show_unsub=True):
    html = render_email(preheader, title, body, header_bg=header_bg, footer_note=footer_note, show_unsubscribe=show_unsub)
    path = os.path.join(OUT, folder, fname)
    with open(path, "w", encoding="utf-8") as f:
        f.write(html)
    # keep a manifest line for reference doc
    MANIFEST.append((folder, fname, subject))

MANIFEST = []

# ============================================================= noreply@ ====

write("noreply", "01-order-confirmation.html",
    "Your Ladies Charm order #LC10482 is confirmed",
    "Thank you for your order — here's everything you need to know.",
    "Order Confirmed",
    eyebrow("Order Confirmed") +
    heading("Thank you for your order, Ayesha") +
    paragraph("We're preparing your pieces with care. You'll get another email the moment your order ships.") +
    card_open() +
    data_row("Order number", "#LC10482") +
    data_row("Order date", "17 July 2026") +
    data_row("Payment method", "Card ending 4821") +
    card_close() +
    subheading("Order summary") +
    line_item("Rose Gold Filigree Drop Earrings", "Qty 1 &middot; Rose Gold", "Rs 2,450") +
    line_item("Kundan Beaded Choker Set", "Qty 1 &middot; Blush", "Rs 4,900") +
    line_item("Seed Bead Findings Pack (50pc)", "Qty 2 &middot; Mixed Gold", "Rs 1,100") +
    divider() +
    data_row("Subtotal", "Rs 8,450") +
    data_row("Shipping", "Rs 200") +
    data_row("Total", "Rs 8,650", bold_value=True, value_color=COLORS["velvet"]) +
    button("Track Your Order", "https://ladiescharm.com/orders/LC10482") +
    subheading("Delivery address") +
    paragraph("Ayesha Raza<br>House 14, Street 6, DHA Phase 5<br>Lahore, Punjab, Pakistan") +
    small_muted("Questions about this order? Reply to this note or write to support@ladiescharm.com.")
)

write("noreply", "02-order-shipped.html",
    "Your order is on its way ✧ #LC10482",
    "Your Ladies Charm order has shipped and is headed your way.",
    "Order Shipped",
    eyebrow("On Its Way") +
    heading("Your order has shipped") +
    paragraph("Good news, Ayesha — order #LC10482 left our Lahore studio and is on its way to you.") +
    card_open() +
    data_row("Courier", "TCS Express") +
    data_row("Tracking number", "TCS8842910PK") +
    data_row("Estimated delivery", "20 &ndash; 22 July 2026") +
    card_close() +
    button("Track Package", "https://ladiescharm.com/orders/LC10482/track") +
    subheading("Shipping to") +
    paragraph("Ayesha Raza<br>House 14, Street 6, DHA Phase 5<br>Lahore, Punjab, Pakistan") +
    small_muted("Someone should be available to receive the package, as most items are shipped in protective jewelry boxes.")
)

write("noreply", "03-order-delivered.html",
    "Delivered! Enjoy your Ladies Charm pieces ✧",
    "Your order has arrived. We'd love to know what you think.",
    "Order Delivered",
    eyebrow("Delivered") +
    heading("It's arrived, Ayesha") +
    paragraph("Order #LC10482 was delivered today. We hope every piece feels as lovely in hand as it looked on screen.") +
    button("Leave a Review", "https://ladiescharm.com/orders/LC10482/review") +
    divider() +
    subheading("Something not quite right?") +
    paragraph("If an item arrived damaged or isn't what you expected, we'll make it right within 3 days of delivery.") +
    secondary_link("Start a return or exchange &rarr;", "https://ladiescharm.com/orders/LC10482/return")
)

write("noreply", "04-order-cancelled.html",
    "Your Ladies Charm order #LC10482 has been cancelled",
    "Here's a summary of your cancelled order and refund.",
    "Order Cancelled",
    eyebrow("Order Cancelled", color=COLORS["charcoal"]) +
    heading("Your order was cancelled") +
    paragraph("Order #LC10482 has been cancelled as requested. No further charges will be made.") +
    card_open() +
    data_row("Order number", "#LC10482") +
    data_row("Reason", "Cancelled by customer") +
    data_row("Refund amount", "Rs 8,650", bold_value=True, value_color=COLORS["velvet"]) +
    card_close() +
    alert_box("If this order was paid online, your refund is now marked as pending. Our team processes refunds manually and will confirm once it's complete &mdash; please allow a few business days.") +
    button("Continue Shopping", "https://ladiescharm.com/shop") +
    small_muted("Didn't request this cancellation? Contact support@ladiescharm.com right away.")
)

write("noreply", "05-payment-failed.html",
    "We couldn't process payment for your order",
    "There was an issue with your payment — no charge was made.",
    "Payment Failed",
    eyebrow("Payment Issue", color=COLORS["charcoal"]) +
    heading("We couldn't complete your payment") +
    paragraph("Your card was declined while placing order #LC10483, so nothing was charged and your items are still saved in your cart.") +
    alert_box("Common causes: insufficient funds, incorrect CVV, or your bank blocking online transactions. You can try again with the same or a different card.") +
    button("Retry Payment", "https://ladiescharm.com/checkout/LC10483") +
    small_muted("If this keeps happening, write to support@ladiescharm.com and we'll help you complete the order manually.")
)

write("noreply", "06-discount-code.html",
    "A little something for you — 15% off ✧",
    "Enjoy 15% off your next Ladies Charm order.",
    "A Gift For You",
    eyebrow("Just For You") +
    heading("15% off, on us") +
    paragraph("As a thank-you for shopping with Ladies Charm, here's a code for 15% off your next order of jewelry, beads, or findings.") +
    code_box("CHARM15") +
    button("Shop Now", "https://ladiescharm.com/shop?promo=CHARM15") +
    small_muted("Valid through 31 July 2026. One use per customer. Cannot be combined with other offers."),
    header_bg=COLORS["rose"]
)

write("noreply", "07-back-in-stock.html",
    "Back in stock: Kundan Beaded Choker Set",
    "The piece you wanted is available again — for now.",
    "Back In Stock",
    eyebrow("Back In Stock") +
    heading("It's back — and it may not last") +
    paragraph("The Kundan Beaded Choker Set you saved is back in stock. A few of our restocks sell out within days, so we wanted you to be first to know.") +
    card_open() +
    data_row("Item", "Kundan Beaded Choker Set") +
    data_row("Color", "Blush") +
    data_row("Price", "Rs 4,900", bold_value=True, value_color=COLORS["velvet"]) +
    card_close() +
    button("Buy Now", "https://ladiescharm.com/products/kundan-beaded-choker-set") +
    small_muted("You're receiving this because you asked to be notified when this item was restocked.")
)

write("noreply", "08-abandoned-cart.html",
    "You left something beautiful behind",
    "Your cart is saved and ready whenever you are.",
    "Your Cart Is Waiting",
    eyebrow("Still In Your Cart") +
    heading("You left these behind, Ayesha") +
    paragraph("No rush — we've saved your cart. Here's what's waiting for you:") +
    line_item("Rose Gold Filigree Drop Earrings", "Qty 1 &middot; Rose Gold", "Rs 2,450") +
    line_item("Seed Bead Findings Pack (50pc)", "Qty 2 &middot; Mixed Gold", "Rs 1,100") +
    divider() +
    button("Complete Your Purchase", "https://ladiescharm.com/cart") +
    small_muted("Items in your cart aren't reserved and may sell out.")
)

# ============================================================= auth@ =======

write("auth", "01-verify-email.html",
    "Verify your email for Ladies Charm",
    "One click to confirm your email address.",
    "Verify Your Email",
    eyebrow("Confirm Your Email") +
    heading("Welcome to Ladies Charm") +
    paragraph("Thanks for creating an account. Please confirm this is your email address to activate it.") +
    button("Verify Email Address", "https://ladiescharm.com/verify?token=abc123") +
    small_muted("This link expires in 24 hours. If you didn't create a Ladies Charm account, you can safely ignore this email."),
    footer_note="This is a security-related email sent to confirm account ownership.",
    show_unsub=False
)

write("auth", "02-welcome.html",
    "Welcome to Ladies Charm, Ayesha ✧",
    "Your account is ready — here's what to explore first.",
    "Welcome",
    eyebrow("Account Verified") +
    heading("You're all set, Ayesha") +
    paragraph("Your email is confirmed and your Ladies Charm account is ready. From delicate everyday pieces to findings for your own creations, we're glad to have you.") +
    button("Start Shopping", "https://ladiescharm.com/shop") +
    divider() +
    subheading("A few places to start") +
    paragraph("&middot; New Arrivals &mdash; the latest additions to the collection<br>&middot; Beads &amp; Findings &mdash; for makers and hobbyists<br>&middot; Your Wishlist &mdash; save pieces for later"),
    header_bg=COLORS["rose"]
)

write("auth", "03-password-reset.html",
    "Reset your Ladies Charm password",
    "Use this link to choose a new password.",
    "Reset Your Password",
    eyebrow("Password Reset") +
    heading("Reset your password") +
    paragraph("We received a request to reset the password on your Ladies Charm account. Click below to choose a new one.") +
    button("Reset Password", "https://ladiescharm.com/reset-password?token=xyz789") +
    alert_box("This link expires in 60 minutes. If you didn't request this, no action is needed — your password will remain unchanged.") +
    small_muted("For your security, this request was received from Lahore, Pakistan."),
    footer_note="This is a security-related email sent in response to a password reset request.",
    show_unsub=False
)

write("auth", "04-password-changed.html",
    "Your Ladies Charm password was changed",
    "Confirming your password was just updated.",
    "Password Changed",
    eyebrow("Security Update") +
    heading("Your password was changed") +
    paragraph("This confirms the password on your Ladies Charm account was successfully changed just now.") +
    card_open() +
    data_row("When", "17 July 2026, 3:42 PM PKT") +
    data_row("Location", "Lahore, Pakistan") +
    card_close() +
    alert_box("If you made this change, no action is needed. If this wasn't you, secure your account immediately.") +
    button("Secure My Account", "https://ladiescharm.com/account/security"),
    footer_note="This is a security-related email sent to confirm an account change.",
    show_unsub=False
)

write("auth", "05-otp-login.html",
    "Your Ladies Charm login code: 481290",
    "Use this one-time code to sign in.",
    "Your Login Code",
    eyebrow("One-Time Code") +
    heading("Your sign-in code") +
    paragraph("Enter this code to finish signing in to your Ladies Charm account.") +
    code_box("481290") +
    small_muted("This code expires in 10 minutes. Never share this code &mdash; Ladies Charm staff will never ask for it."),
    footer_note="This is a security-related email sent to verify a sign-in attempt.",
    show_unsub=False
)

# ============================================================= support@ ====

write("support", "01-ticket-received.html",
    "We've received your request — #SUP-3391",
    "Your support ticket has been logged. Here's what happens next.",
    "Support Ticket Received",
    eyebrow("Ticket Received") +
    heading("We've got your message, Ayesha") +
    paragraph("Thanks for reaching out. Our team typically responds within 24 hours on business days.") +
    card_open() +
    data_row("Ticket number", "#SUP-3391") +
    data_row("Subject", "Question about ring sizing") +
    data_row("Status", "Open", bold_value=True, value_color=COLORS["rose"]) +
    card_close() +
    button("View Your Ticket", "https://ladiescharm.com/support/tickets/3391") +
    small_muted("You can reply directly to this email to add more details to your ticket.")
)

write("support", "02-ticket-reply.html",
    "New reply on your ticket #SUP-3391",
    "Our support team has replied to your request.",
    "New Reply",
    eyebrow("New Reply") +
    heading("We've replied to your ticket") +
    quote_box("Our rings run true to standard PK sizing. For the choker set you asked about, we'd suggest Blush based on the photos you sent.", "&mdash; Hina, Ladies Charm Support") +
    button("View Full Conversation", "https://ladiescharm.com/support/tickets/3391") +
    small_muted("Ticket #SUP-3391 &middot; Reply to this email to respond directly.")
)

write("support", "03-ticket-resolved.html",
    "Your ticket #SUP-3391 has been resolved",
    "We've marked your support request as resolved.",
    "Ticket Resolved",
    eyebrow("Resolved") +
    heading("This ticket is now resolved") +
    paragraph("We've marked ticket #SUP-3391 as resolved. If this didn't fully answer your question, you can reopen it any time.") +
    button("Reopen Ticket", "https://ladiescharm.com/support/tickets/3391") +
    divider() +
    paragraph("How did we do?", size="14px") +
    paragraph("&#9733;&#9733;&#9733;&#9733;&#9733; &mdash; ") + secondary_link("Rate this support experience", "https://ladiescharm.com/support/tickets/3391/rate")
)

# ============================================================= disputes@ ===

write("disputes", "01-dispute-received.html",
    "We've received your dispute — case #DSP-0142",
    "Your dispute has been logged and is under review.",
    "Dispute Received",
    eyebrow("Dispute Filed", color=COLORS["velvet"]) +
    heading("We've received your dispute") +
    paragraph("Thank you for letting us know. We take order issues seriously and have opened a case to look into this.") +
    card_open() +
    data_row("Case number", "#DSP-0142") +
    data_row("Related order", "#LC10482") +
    data_row("Reason", "Item not as described") +
    data_row("Status", "Under review", bold_value=True, value_color=COLORS["rose"]) +
    card_close() +
    alert_box("We typically review disputes within 3&ndash;5 business days. We may reach out for photos or extra details.") +
    button("View Case Details", "https://ladiescharm.com/disputes/DSP-0142")
)

write("disputes", "02-dispute-resolved-approved.html",
    "Resolved: your refund for case #DSP-0142 is approved",
    "Good news — your dispute has been resolved in your favor.",
    "Dispute Resolved — Refund Approved",
    eyebrow("Dispute Resolved") +
    heading("Your refund has been approved") +
    paragraph("After reviewing case #DSP-0142, we've approved a refund. We're sorry the item didn't meet expectations.") +
    card_open() +
    data_row("Case number", "#DSP-0142") +
    data_row("Refund amount", "Rs 4,900", bold_value=True, value_color=COLORS["velvet"]) +
    data_row("Refund method", "Bank transfer / JazzCash / Easypaisa") +
    data_row("Expected timeline", "1&ndash;2 business days to initiate") +
    card_close() +
    button("View Case Details", "https://ladiescharm.com/disputes/DSP-0142") +
    small_muted("Questions about your refund? Reply to this email or write to disputes@ladiescharm.com.")
)

write("disputes", "03-dispute-resolved-denied.html",
    "Update on your dispute — case #DSP-0142",
    "A decision has been made on your dispute case.",
    "Dispute Decision",
    eyebrow("Dispute Decision", color=COLORS["charcoal"]) +
    heading("An update on case #DSP-0142") +
    paragraph("After a careful review, including the photos and order details provided, we're unable to approve a refund for this case.") +
    card_open() +
    data_row("Case number", "#DSP-0142") +
    data_row("Decision", "Refund not approved") +
    card_close() +
    quote_box("The item received matches the listed dimensions and materials, and no manufacturing defect was found on inspection.", "&mdash; Ladies Charm Disputes Team") +
    paragraph("If you have additional information that wasn't included in your original claim, you're welcome to appeal this decision.") +
    button("Appeal This Decision", "https://ladiescharm.com/disputes/DSP-0142/appeal")
)

# ============================================================= contact@ ====

write("contact", "01-contact-autoreply.html",
    "We've received your message",
    "Thanks for contacting Ladies Charm — here's what to expect.",
    "Message Received",
    eyebrow("Message Received") +
    heading("Thanks for writing in, Ayesha") +
    paragraph("We've received your message and someone from our team will get back to you within 1&ndash;2 business days.") +
    card_open() +
    data_row("Subject", "Wholesale inquiry &mdash; beads &amp; findings") +
    data_row("Reference", "#CT-2091") +
    card_close() +
    small_muted("For order-specific questions, you'll usually hear back faster from support@ladiescharm.com.")
)

write("contact", "02-contact-admin-notification.html",
    "New contact form submission — #CT-2091",
    "A new message has come in through the contact form.",
    "New Contact Submission",
    eyebrow("New Submission", color=COLORS["velvet"]) +
    heading("New message from the contact form") +
    card_open() +
    data_row("Name", "Ayesha Raza") +
    data_row("Email", "ayesha.raza@example.com") +
    data_row("Phone", "+92 300 1234567") +
    data_row("Reference", "#CT-2091") +
    card_close() +
    subheading("Message") +
    quote_box("Hi, I run a small home jewelry business and I'm interested in bulk pricing on your seed bead findings packs. Could someone share a wholesale catalog?") +
    button("Reply to Ayesha", "mailto:ayesha.raza@example.com"),
    header_bg=COLORS["velvet"], show_unsub=False
)

# ============================================================= admin@ ======

write("admin", "01-new-order-alert.html",
    "New order received — #LC10482 (Rs 8,650)",
    "A new order just came in.",
    "New Order",
    eyebrow("New Order", color=COLORS["velvet"]) +
    heading("New order placed") +
    card_open() +
    data_row("Order number", "#LC10482") +
    data_row("Customer", "Ayesha Raza") +
    data_row("Items", "3") +
    data_row("Total", "Rs 8,650", bold_value=True, value_color=COLORS["velvet"]) +
    data_row("Payment", "Paid &middot; Card") +
    card_close() +
    button("View in Dashboard", "https://ladiescharm.com/admin/orders/LC10482"),
    header_bg=COLORS["velvet"], show_unsub=False
)

write("admin", "02-low-stock-alert.html",
    "Low stock: Kundan Beaded Choker Set (3 left)",
    "A product is running low on inventory.",
    "Low Stock Alert",
    eyebrow("Inventory Alert", color=COLORS["charcoal"]) +
    heading("Running low on stock") +
    card_open() +
    data_row("Product", "Kundan Beaded Choker Set") +
    data_row("Variant", "Blush") +
    data_row("Current stock", "3 units", bold_value=True, value_color=COLORS["rose"]) +
    data_row("Threshold", "5 units") +
    card_close() +
    button("Restock This Item", "https://ladiescharm.com/admin/products/kundan-beaded-choker-set"),
    header_bg=COLORS["velvet"], show_unsub=False
)

write("admin", "03-new-review-alert.html",
    "New review submitted — awaiting moderation",
    "A customer left a new product review.",
    "New Review",
    eyebrow("New Review", color=COLORS["velvet"]) +
    heading("A new review needs moderation") +
    card_open() +
    data_row("Product", "Rose Gold Filigree Drop Earrings") +
    data_row("Customer", "Ayesha Raza") +
    data_row("Rating", "&#9733;&#9733;&#9733;&#9733;&#9733; (5/5)", bold_value=True, value_color=COLORS["rose"]) +
    card_close() +
    quote_box("Beautifully made and arrived so quickly! The packaging alone felt like a gift.") +
    button("Moderate Review", "https://ladiescharm.com/admin/reviews/9231"),
    header_bg=COLORS["velvet"], show_unsub=False
)

write("admin", "04-new-dispute-alert.html",
    "New dispute filed — case #DSP-0142",
    "A customer has filed a new dispute.",
    "New Dispute Filed",
    eyebrow("Dispute Filed", color=COLORS["charcoal"]) +
    heading("A new dispute needs review") +
    card_open() +
    data_row("Case number", "#DSP-0142") +
    data_row("Order", "#LC10482") +
    data_row("Customer", "Ayesha Raza") +
    data_row("Reason", "Item not as described") +
    card_close() +
    alert_box("SLA: initial review is due within 3 business days.") +
    button("Review Dispute", "https://ladiescharm.com/admin/disputes/DSP-0142"),
    header_bg=COLORS["velvet"], show_unsub=False
)

print(f"Generated {len(MANIFEST)} templates.")
for folder, fname, subject in MANIFEST:
    print(f"  {folder}/{fname:35s} — {subject}")
