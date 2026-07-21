#### LADIES CHARM

**House 172, Q Block, Al Rehman Garden, Lahore District, Punjab**  
**Phone:** 03000437299 | **Email:** contact@ladiescharm.com | **Web:** https://ladiescharm.com  
**NTN Number:** H025514-8  
**Date:** July 19, 2026  

---

# Business Use Case Document

## 1. Business Use Case \& Overview

**Ladies Charm Store** is a direct-to-consumer (D2C) e-commerce retail business specializing in premium women's fashion, accessories, and customized jewelry items. Our primary objective is to provide an intuitive online shopping experience where customers can easily browse our catalog, select product variants (such as sizes, colors, and specific customizations), and securely purchase high-quality retail goods.

Our platform serves retail consumers, operating purely as an online storefront where inventory is managed centrally and dispatched directly to the end consumer.

## 2. Intended Use of Payment Gateway

The payment gateway is a critical component of our e-commerce infrastructure. It will be strictly utilized to accept online payments from customers purchasing physical goods on our website.

**Customer Payment Process:**

1. **Checkout:** After adding desired items to the shopping cart, the customer navigates to the checkout page and enters their shipping/billing information.
2. **Secure Payment:** The customer is presented with the payment gateway interface (embedded securely via API/Checkout integrations) to complete the transaction using card, account, raast and wallet.
3. **Authorization \& Capture:** The gateway securely authorizes and captures the transaction amount, representing the total cost of the physical goods, and shipping fees.
4. **Order Confirmation:** The order is created as **Confirmed** the moment checkout succeeds (COD or online). For online payments, a successful payment webhook/callback from the gateway then updates the order's **payment status** to "Paid" — the order status itself does not change at this point — notifies the customer via email, and queues the order for physical fulfillment.
5. **Refunds Management:** In the event of a return or order cancellation, our administrative team manually issues the refund via bank transfer, JazzCash, or Easypaisa — this applies uniformly whether the original order was paid Cash on Delivery or through the RapidGateway online payment gateway.

## 3. Service Flow \& Delivery Model

Our end-to-end fulfillment process ensures timely and safe delivery of physical goods:

- **Step 1 - Order Processing (Day 1-2):** Once payment is confirmed, the order is routed to our warehouse. Items undergo a quality check and are securely packaged.
- **Step 2 - Dispatch (Day 2-3):** Packaged orders are handed over to our verified third-party logistics (3PL) courier partners. A unique tracking ID is generated and automatically emailed to the customer.
- **Step 3 - Transit \& Delivery (Day 3-7):** The courier partner transports the package to the customer's shipping address. Delivery is confirmed via proof of delivery (POD) provided by the courier.

## 4. Return and Refund Policies

To maintain consumer trust and comply with standard consumer protection guidelines, we enforce a strict, transparent Return and Refund Policy.

### Return Policy

- **Eligibility Window:** Customers may request a return within **3 days** of the delivery date.
- **Condition of Goods:** Items must be unused, unworn, and returned in their original packaging with all tags and protective seals intact.
- **Exceptions:** For hygiene reasons and operational constraints, customized/personalized items are non-returnable unless defective. Beads and findings must be returned in their original sealed packaging.
- **Return Logistics:** Customers can initiate a return through our online portal (Initiate Return on a delivered order). There is currently no reverse-pickup service — customers self-ship the item back to our warehouse using a trackable courier service.

### Refund Policy

- **Inspection \& Approval:** Upon receiving the returned merchandise, our quality check team inspects the items. This process takes 1-2 business days.
- **Refund Initiation:** Once approved, our team manually initiates the refund via bank transfer, JazzCash, or Easypaisa.
- **Refund Destination:** Refunds are sent via **bank transfer, JazzCash, or Easypaisa** — this applies to both Cash on Delivery and RapidGateway (online) orders alike; online refunds are not credited back to the original card. We do not issue cash refunds.
- **Processing Timelines:** We aim to initiate the transfer within 1-2 business days of approval; actual receipt depends on the customer's bank or wallet provider.
- **Cancellations:** Customers can self-cancel an order only while it is still in **Confirmed** status — i.e. before our team begins processing/packing it. Once an order moves to Processing, the customer can no longer cancel it themselves, though our admin team can still cancel it up until it ships if needed. Where the order was already paid, a 100% refund is initiated via bank transfer, JazzCash, or Easypaisa.