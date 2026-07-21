# Order & Payment Status Lifecycle

Here is the complete flow of an order, showing both `order_status` and `payment_status` lifecycles from the moment a customer places an order.

> [!IMPORTANT]
> **`pending` is a cart-only concept.** It describes items sitting in a customer's cart that have **not** been ordered yet — it is never written to the `orders` table. The moment a customer places an order (COD or online payment), a real order row is created and it starts at `confirmed`. There is no "unconfirmed" order state anymore.

## Status Flow Diagram

```mermaid
stateDiagram-v2
    state "Cart (not an order yet)" as Cart {
        [*] --> Cart_Pending : Item added to cart
    }

    state "Order Status Lifecycle" as OrderFlow {
        [*] --> O_Confirmed : Customer Checkout (COD or Online Payment)

        %% Main Fulfillment Flow
        O_Confirmed --> O_Processing : Admin Starts Processing (locks cancel request)
        O_Processing --> O_Shipped : Admin Ships
        O_Shipped --> O_Delivered : Customer Receives

        %% Cancellation Flow
        O_Confirmed --> O_Cancelled : Customer Cancels (Provides Reason)
        O_Processing --> O_Cancelled : Admin Cancels
        O_Shipped --> O_Cancelled : Admin Cancels

        %% Return Flow
        O_Delivered --> O_Return_Requested : Customer Initiates Return
        O_Return_Requested --> O_Returned : Admin Approves Return

        %% Reorder Action
        O_Cancelled --> Cart_Pending : Customer Reorders (Creates New Cart Items)
        O_Returned --> Cart_Pending : Customer Reorders (Creates New Cart Items)
    }

    state "Payment Status Lifecycle" as PaymentFlow {
        [*] --> P_Pending : Checkout

        P_Pending --> P_Failed : RapidPay Fails
        P_Pending --> P_Paid : RapidPay Success / COD Collected

        P_Paid --> P_Refund_Pending : Order Cancelled / Returned
        P_Refund_Pending --> P_Refunded : Admin Issues Manual Refund
    }

    state "Review Status Lifecycle" as ReviewFlow {
        [*] --> R_Pending : Customer Submits Review (Post-Delivery)

        R_Pending --> R_Approved : Admin Approves
        R_Pending --> R_Rejected : Admin Rejects
    }

    %% Cross-Flow Connections (How the lifecycles interact)
    O_Cancelled --> P_Refund_Pending : Triggers Refund Pending (If Paid)
    O_Returned --> P_Refund_Pending : Triggers Refund Pending (If Paid)
    O_Delivered --> R_Pending : Unlocks Review Submission
```

---

## Detailed Step-by-Step Flow

### 1. Cart (`pending` — not an order)
While a customer is browsing and adding items to their cart, nothing exists in the `orders` table yet. This is the only stage `pending` describes. As soon as checkout succeeds, a real order row is created — it does **not** pass through a `pending` order status.

### 2. Order Placement (Checkout)
When a customer clicks "Place Order" at checkout:
* **Order Flow**: `confirmed` — the order has been placed successfully, whether paid via COD or online payment.
* **Payment Flow**: `pending`
* **Method**: `cod` (Cash on Delivery) or `rapidpay` (Online)

### 3. Payment
* **For Cash on Delivery (COD):**
  * Payment remains `pending` until delivery.
* **For RapidGateway (Online Payment):**
  * The customer pays on the payment gateway.
  * Once the payment succeeds, the payment becomes `paid`.
  * *(Note: The order status is already `confirmed` at this point — payment success does not change the order status, only `payment_status`.)*
  * *If payment fails*, payment becomes `failed` (the order itself stays `confirmed` so the customer can retry or the admin can follow up).

### 4. Fulfillment
The admin manages the order from the Admin Dashboard:
* **Processing**: Admin manually changes order from `confirmed` to `processing` once they start preparing/packing it. **This is the point that locks the customer's cancel request** — a customer can only self-cancel while the order is still `confirmed`.
* **Shipping**: Admin hands the package to the courier and changes order to `shipped`.
* **Delivery**: The package arrives, and the admin updates order to `delivered`.
  * *If COD*: The courier collects the money, and payment becomes `paid`.
  * *Note: Once `delivered`, customers unlock the ability to write a product review.*

### 5. Cancellation Flow
* **Customer Cancel:**
  * Customers can only cancel an order while its status is still `confirmed` (i.e. before the admin has started `processing` it).
  * When clicked: order changes to `cancelled`. They must provide a reason, which is saved in the `cancellations` table.
  * **Refund logic**: If payment was `paid`, the system automatically marks it as `refund_pending`.
* **Admin Cancel:**
  * Admins can cancel an order at almost any stage (e.g., out of stock) — `confirmed`, `processing`, or `shipped`.
  * **Refund logic**: Changing the status to `cancelled` from the admin panel automatically sets the payment to `refund_pending` if they paid online.

### 6. Return Flow
Returns happen *after* an order is completed.
* **Customer Initiates:**
  * Once an order is `delivered`, the customer can click "Initiate Return".
  * They provide a reason, which is logged in the `returns` table.
  * **Order** automatically updates to `return_requested`.
* **Admin Approves:**
  * The admin receives the physical product back from the courier.
  * The admin goes to the dashboard and changes the order status to `returned`.
  * **Refund logic**: If the original payment was `paid`, it automatically changes to `refund_pending`.

---

### 7. Product Review Flow
Customers can write reviews for the products they purchased only *after* the order has been delivered.
* **Customer Submits:**
  * The customer clicks "Write a Review" on a `delivered` order.
  * They provide a rating, title, and comment.
  * The review is created in the database with a `review_status` of `pending`.
* **Admin Moderation:**
  * The admin reviews the submission from the Admin Dashboard.
  * **Approved**: Admin changes status to `approved` and the review goes live on the product page.
  * **Rejected**: Admin changes status to `rejected` and the review is hidden.

---

### 8. Reorder Flow
When an order reaches a terminal unsuccessful state (Cancelled or Returned), the customer has the option to quickly purchase the same items again.
* **Customer Clicks Reorder:**
  * They click "Reorder Items" on a `cancelled` or `returned` order.
  * The system fetches all items from that historical order.
  * The items are added directly to the user's active cart (`pending`, cart-only — no order row is touched).
  * The customer is redirected to the `/cart` page where they can proceed to standard Checkout, which will spawn a **new** order that starts at `confirmed` (the original order's status remains unchanged).

---

> [!IMPORTANT]
> **Manual Financial Refunds**
> When a paid order is cancelled or returned, the system changes the status to **`refund_pending`**. Refunds are **not** issued automatically through RapidGateway — whether the original order was paid via COD or RapidGateway, the admin manually sends the money back via bank transfer, JazzCash, or Easypaisa. Once that transfer is sent, you can update the system status to `refunded`.

---

## Order Status Reference

| Status              | Meaning                                                                                        | Who sets it                |
|----------------------|--------------------------------------------------------------------------------------------------|------------------------------|
| *(cart, no status)*  | Items sitting in a cart — not an order yet. Conceptually "pending".                              | Customer (adding to cart)   |
| `confirmed`          | Order successfully placed via COD or online payment. Cancellable.                                | System (at checkout)        |
| `processing`         | Admin has started preparing/packing the order. **Cancel is now locked.**                         | Admin                        |
| `shipped`            | Handed to the courier.                                                                            | Admin                        |
| `delivered`          | Package received by the customer. Unlocks reviews.                                                | Admin                        |
| `return_requested`   | Customer requested a return after delivery.                                                       | Customer                     |
| `returned`           | Admin approved and received the returned product.                                                 | Admin                        |
| `cancelled`          | Order cancelled (by customer while `confirmed`, or by admin at any stage before `delivered`).     | Customer or Admin            |
