# Order & Payment Status Lifecycle

Here is the complete flow of an order, showing both `order_status` and `payment_status` lifecycles from the moment a customer places an order.

## Status Flow Diagram

```mermaid
stateDiagram-v2
    state "Order Status Lifecycle" as OrderFlow {
        [*] --> O_Pending : Customer Checkout
        
        %% Main Fulfillment Flow
        O_Pending --> O_Confirmed : Admin Accepts Order
        O_Confirmed --> O_Shipped : Admin Ships
        O_Shipped --> O_Delivered : Customer Receives
        
        %% Cancellation Flow
        O_Pending --> O_Cancelled : Customer Cancels (Provides Reason)
        O_Confirmed --> O_Cancelled : Admin Cancels
        O_Shipped --> O_Cancelled : Admin Cancels
        
        %% Return Flow
        O_Delivered --> O_Return_Requested : Customer Initiates Return
        O_Return_Requested --> O_Returned : Admin Approves Return

        %% Reorder Action
        O_Cancelled --> O_Pending : Customer Reorders (Creates New Cart/Order)
        O_Returned --> O_Pending : Customer Reorders (Creates New Cart/Order)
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

### 1. Order Placement (Checkout)
When a customer clicks "Place Order" at checkout:
* **Order Flow**: `pending`
* **Payment Flow**: `pending`
* **Method**: `cod` (Cash on Delivery) or `rapidpay` (Online)

### 2. Payment
* **For Cash on Delivery (COD):**
  * Payment remains `pending` until delivery.
* **For RapidGateway (Online Payment):**
  * The customer pays on the payment gateway.
  * Once the payment succeeds, the payment becomes `paid`. 
  * *(Note: The order status remains `pending` until an Admin manually confirms it)*
  * *If payment fails*, payment becomes `failed`.

### 3. Fulfillment
The admin manages the order from the Admin Dashboard:
* **Confirmation / Processing**: Admin manually changes order to `confirmed`. This means the order has been accepted and is being processed.
* **Shipping**: Admin hands the package to the courier and changes order to `shipped`.
* **Delivery**: The package arrives, and the admin updates order to `delivered`.
  * *If COD*: The courier collects the money, and payment becomes `paid`.
  * *Note: Once `delivered`, customers unlock the ability to write a product review.*

### 4. Cancellation Flow
Cancellations can happen before the order is fulfilled.
* **Customer Cancel:**
  * Customers can only cancel an order if its status is still `pending`.
  * When clicked: order changes to `cancelled`. They must provide a reason, which is saved in the `cancellations` table.
  * **Refund logic**: If payment was `paid`, the system automatically marks it as `refund_pending`.
* **Admin Cancel:**
  * Admins can cancel an order at almost any stage (e.g., out of stock).
  * **Refund logic**: Changing the status to `cancelled` from the admin panel automatically sets the payment to `refund_pending` if they paid online.

### 5. Return Flow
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

### 6. Product Review Flow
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

### 7. Reorder Flow
When an order reaches a terminal unsuccessful state (Cancelled or Returned), the customer has the option to quickly purchase the same items again.
* **Customer Clicks Reorder:** 
  * They click "Reorder Items" on a `cancelled` or `returned` order.
  * The system fetches all items from that historical order.
  * The items are added directly to the user's active cart.
  * The customer is redirected to the `/cart` page where they can proceed to standard Checkout, which will spawn a **new** `O_Pending` order (the original order's status remains unchanged).

---

> [!IMPORTANT]
> **Manual Financial Refunds**
> When a paid order is cancelled or returned, the system changes the status to **`refund_pending`**. **RapidGateway does not issue refunds automatically**. You must log into your RapidGateway merchant portal to issue the actual money back to the customer's card. Once you do that, you can update the system status to `refunded`.
