## 1. Complete System Diagram (Exact Schema Terms)

```mermaid
stateDiagram-v2
    direction TB

    %% --- CLASS COLOR DEFINITIONS ---
    classDef orderStatus fill:#eff6ff,stroke:#2563eb,stroke-width:2px,color:#1e3a8a,font-weight:bold
    classDef postexStatus fill:#faf5ff,stroke:#9333ea,stroke-width:2px,color:#581c87,font-weight:bold
    classDef paymentStatus fill:#ecfdf5,stroke:#10b981,stroke-width:2px,color:#064e3b,font-weight:bold
    classDef reviewStatus fill:#fffbe2,stroke:#d97706,stroke-width:2px,color:#78350f,font-weight:bold
    classDef returnStatus fill:#ffe4e6,stroke:#f43f5e,stroke-width:2px,color:#881337,font-weight:bold

    %% --- ORDER STATUS LIFECYCLE ---
    state "order_status.pending" as OS_pending
    state "order_status.confirmed" as OS_confirmed
    state "order_status.processing" as OS_processing
    state "order_status.shipped" as OS_shipped
    state "order_status.delivered" as OS_delivered
    state "order_status.cancelled_by_admin" as OS_cancelled_by_admin
    state "order_status.cancelled_by_customer" as OS_cancelled_by_customer
    state "order_status.return_requested" as OS_return_requested
    state "order_status.returned" as OS_returned

    OS_pending --> OS_confirmed : Online Payment Verified / Checkout Complete
    OS_confirmed --> OS_processing : Admin Starts Processing / Books PostEx
    OS_processing --> OS_shipped : PostEx Picked / En-Route
    OS_shipped --> OS_delivered : PostEx Delivered

    OS_confirmed --> OS_cancelled_by_customer : Customer Cancels
    OS_confirmed --> OS_cancelled_by_admin : Admin Cancels
    OS_processing --> OS_cancelled_by_admin : Admin Cancels

    %% --- RETURN STATUS LIFECYCLE ---
    state "return_status.pending" as RetS_pending
    state "return_status.approved" as RetS_approved
    state "return_status.rejected" as RetS_rejected
    state "return_status.completed" as RetS_completed

    OS_delivered --> OS_return_requested : Customer Initiates Return
    OS_return_requested --> RetS_pending : Creates Return Record
    RetS_pending --> RetS_approved : Admin Books PostEx Return
    RetS_pending --> RetS_rejected : Admin Rejects Return
    RetS_approved --> RetS_completed : Reverse Parcel Delivered to Seller (`PX_6`)

    %% --- POSTEX FORWARD & REVERSE COURIER LIFECYCLE ---
    state "postex_status.1 (Unbooked)" as PX_1
    state "postex_status.2 (Booked)" as PX_2
    state "postex_status.7 (Un-Assigned By Me)" as PX_7
    state "postex_status.15 (Picked By PostEx)" as PX_15
    state "postex_status.3 (PostEx WareHouse)" as PX_3
    state "postex_status.18 (En-Route to PostEx Warehouse)" as PX_18
    state "postex_status.4 (Out For Delivery)" as PX_4
    state "postex_status.5 (Delivered)" as PX_5
    state "postex_status.17 (Attempted)" as PX_17
    state "postex_status.9 (Delivery Under Review)" as PX_9
    state "postex_status.16 (Out For Return)" as PX_16
    state "postex_status.6 (Returned)" as PX_6
    state "postex_status.8 (Expired)" as PX_8

    OS_confirmed --> PX_1 : Admin Clicks 'Book PostEx' OR Auto-Book PostEx (Checkout / Payment Success)
    PX_1 --> PX_2 : PostEx System Assigns

    %% Forward Cancel & Rebook Loop
    PX_1 --> PX_7 : Admin Clicks 'Cancel PostEx'
    PX_7 --> PX_1 : Admin Clicks 'Rebook PostEx'

    %% Delivery Journey
    PX_2 --> PX_15 : Rider Collects Parcel
    PX_15 --> PX_3 : At Sorting Hub
    PX_3 --> PX_18 : Hub-to-Hub Transit
    PX_18 --> PX_4 : Assigned to Local Rider

    PX_4 --> PX_5 : Delivered & Cash Collected
    PX_4 --> PX_17 : Delivery Failed

    PX_17 --> PX_9 : Issue Investigation
    PX_17 --> PX_16 : Max Attempts Exceeded

    PX_16 --> PX_6 : Returned to Seller
    PX_2 --> PX_8 : Expired

    %% --- PAYMENT METHOD & STATUS LIFECYCLE ---
    state "payment_method.cod" as PM_cod
    state "payment_method.rapidpay" as PM_rapidpay

    state "payment_status.pending" as PS_pending
    state "payment_status.paid" as PS_paid
    state "payment_status.failed" as PS_failed
    state "payment_status.refund_pending" as PS_refund_pending
    state "payment_status.refunded" as PS_refunded

    [*] --> PM_cod
    [*] --> PM_rapidpay

    PM_cod --> PS_pending : Order Created
    PM_rapidpay --> PS_paid : Payment Approved
    PM_rapidpay --> PS_failed : Payment Declined

    PS_paid --> PS_refund_pending : Order Cancelled / Returned
    PS_refund_pending --> PS_refunded : Admin Processes Manual Transfer
    PS_pending --> OS_confirmed: Checkout Succeeded
    PS_paid --> OS_confirmed : Checkout Succeeded

    %% --- REVIEW STATUS LIFECYCLE ---
    state "review_status.pending" as RS_pending
    state "review_status.approved" as RS_approved
    state "review_status.rejected" as RS_rejected

    RS_pending --> RS_approved : Admin Approves
    RS_pending --> RS_rejected : Admin Rejects

    %% --- CROSS-FLOW CASCADE TRIGGERS ---
    PX_15 --> OS_shipped : Syncs Forward Pickup
    PX_5 --> OS_delivered : Syncs Forward Delivery
    PX_5 --> PS_paid : If payment_method.cod

    PX_6 --> RetS_completed : IF Reverse Booking (Customer Return)
    PX_6 --> OS_returned : IF Forward Booking (Failed Delivery/RTO)

    RetS_completed --> OS_returned : Updates order_status
    RetS_rejected --> OS_delivered : Reverts order_status
    RetS_approved --> PS_refund_pending : If payment_status == 'paid'

    OS_cancelled_by_admin --> PS_refund_pending : If payment_status == 'paid'
    OS_cancelled_by_customer --> PS_refund_pending : If payment_status == 'paid'
    OS_delivered --> RS_pending : Customer Submits Review

    %% --- CLASS ASSIGNMENTS ---
    class OS_pending,OS_confirmed,OS_processing,OS_shipped,OS_delivered,OS_cancelled_by_admin,OS_cancelled_by_customer,OS_return_requested,OS_returned orderStatus
    class PX_1,PX_2,PX_7,PX_15,PX_3,PX_18,PX_4,PX_5,PX_17,PX_9,PX_16,PX_6,PX_8 postexStatus
    class PM_cod,PM_rapidpay,PS_pending,PS_paid,PS_failed,PS_refund_pending,PS_refunded paymentStatus
    class RS_pending,RS_approved,RS_rejected reviewStatus
    class RetS_pending,RetS_approved,RetS_rejected,RetS_completed returnStatus


```

---

## 2. Customer UI Action Buttons Matrix

These rules control which buttons render on the customer's order detail and account pages based on database state combinations.

> **Note — Auto-Book PostEx:** when the `auto_book_postex` store setting is on
> (default: **on** — see `getAutoBookPostExSetting` in `app/admin/actions.ts`),
> checkout (COD) and the payment-success page (RapidPay) book the PostEx
> courier immediately, without an admin clicking "Book PostEx" and without
> moving `order_status` out of `'confirmed'`. So `postex_status == 1
> (Unbooked)` while `order_status == 'confirmed'` is the common case, not an
> edge case — which is why **Cancel Order** below has to check for it.

| Button Label | Visible / Enabled Conditions | Hidden / Disabled Conditions | Triggered State Transition |
| ------------------- | ----------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| **Cancel Order** | `order_status == 'confirmed'` | `order_status` in (`'processing'`, `'shipped'`, `'delivered'`, `'cancelled_by_admin'`, `'cancelled_by_customer'`, `'return_requested'`, `'returned'`) | Sets `order_status` ➔ `'cancelled_by_customer'`. If `payment_status == 'paid'`, sets `payment_status` ➔ `'refund_pending'`. If `postex_status == 1`, calls PostEx Cancel API & sets `postex_status` ➔ `7` |
| **Initiate Return** | `order_status == 'delivered'` **AND** no record in `returns` table      | `order_status != 'delivered'` **OR** `returns` record already exists | Sets `order_status` ➔ `'return_requested'`. Creates `returns` record with `return_status` ➔ `'pending'` |
| **Write Review**    | `order_status == 'delivered'` **AND** no review exists for product/user | `order_status != 'delivered'` **OR** `review_status` exists | Creates `product_reviews` record with `review_status` ➔ `'pending'` |
| **Reorder Items** | `order_status` in (`'delivered'`, `'cancelled_by_admin'`, `'cancelled_by_customer'`, `'returned'`) | `order_status` in (`'confirmed'`, `'processing'`, `'shipped'`, `'return_requested'`) | Fetches order items and adds them to active cart (`pending`) |

---

## 3. Admin Panel Action Buttons Matrix

These rules dictate which management controls appear in the Admin Dashboard for order, shipment, return, review, and payment processing.

### A. Order & Courier Management

| Button Label      | Visible / Enabled Conditions                                                   | Hidden / Disabled Conditions                                                                                                                         | Triggered State Transition                                                                                                                                                                    |
| ----------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Book PostEx**   | `order_status == 'confirmed'` **AND** `postex_status IS NULL`                  | `postex_status IS NOT NULL` **OR** `order_status` in (`'cancelled_by_admin'`, `'cancelled_by_customer'`, `'processing'`, `'shipped'`, `'delivered'`, `'return_requested'`, `'returned'`) | Calls PostEx API. Sets `postex_status` ➔ `1 (Unbooked)`. Sets `order_status` ➔ `'processing'`                                                                                                 |
| **Cancel PostEx** | `postex_status == 1 (Unbooked)`                                                | `postex_status != 1 (Unbooked)`                                                                                                                      | Calls PostEx Cancel API. Sets `postex_status` ➔ `7 (Un-Assigned By Me)`                                                                                                                       |
| **Rebook PostEx** | `postex_status == 7 (Un-Assigned By Me)` **AND** `order_status` not in (`'cancelled_by_admin'`, `'cancelled_by_customer'`) | `postex_status != 7` **OR** `order_status` in (`'cancelled_by_admin'`, `'cancelled_by_customer'`)                                                                                            | Re-submits parcel to PostEx. Sets `postex_status` ➔ `1 (Unbooked)`                                                                                                                            |
| **Cancel Order**  | `order_status` in (`'confirmed'`, `'processing'`)                              | `order_status` in (`'shipped'`, `'delivered'`, `'cancelled_by_admin'`, `'cancelled_by_customer'`, `'return_requested'`, `'returned'`)                                                    | Sets `order_status` ➔ `'cancelled_by_admin'`. If `payment_status == 'paid'`, sets `payment_status` ➔ `'refund_pending'`. If `postex_status == 1`, calls PostEx Cancel API & sets `postex_status` ➔ `7` |

### B. Return Requests Management

| Button Label           | Visible / Enabled Conditions                                             | Hidden / Disabled Conditions                                   | Triggered State Transition                                                                                                                                          |
| ---------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Book PostEx Return** | `order_status == 'return_requested'` **OR** `return_status == 'pending'` | `return_status` in (`'approved'`, `'rejected'`, `'completed'`) | Sets `return_status` ➔ `'approved'`. Creates PostEx Reverse order (`orderType: reverse`). If `payment_status == 'paid'`, sets `payment_status` ➔ `'refund_pending'` |
| **Reject Return**      | `return_status == 'pending'`                                             | `return_status` in (`'approved'`, `'rejected'`, `'completed'`) | Sets `return_status` ➔ `'rejected'`, reverts `order_status` ➔ `'delivered'`.                                                                                         |

### C. Reviews & Refund Moderation

| Button Label       | Visible / Enabled Conditions         | Hidden / Disabled Conditions                                          | Triggered State Transition                                                                  |
| ------------------ | ------------------------------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| **Approve Review** | `review_status == 'pending'`         | `review_status` in (`'approved'`, `'rejected'`)                       | Sets `review_status` ➔ `'approved'` (Review goes live)                                      |
| **Reject Review**  | `review_status == 'pending'`         | `review_status` in (`'approved'`, `'rejected'`)                       | Sets `review_status` ➔ `'rejected'` (Review hidden)                                         |
| **Process Refund** | `payment_status == 'refund_pending'` | `payment_status` in (`'pending'`, `'paid'`, `'failed'`, `'refunded'`) | Admin manually sends money & sets `payment_status` ➔ `'refunded'` |

---

## 4. Webhook & System-Automated Transitions (No Buttons Needed)

These transitions require **no manual button clicks**; they are triggered via PostEx courier webhooks:

- **Shipment Handoff (Forward):**
- `postex_status` ➔ `15 (Picked By PostEx)` automatically sets:
- `order_status` ➔ `'shipped'`

- **Delivery Completion (Forward):**
- `postex_status` ➔ `5 (Delivered)` automatically sets:
- `order_status` ➔ `'delivered'`
- `payment_status` ➔ `'paid'` _(if `payment_method == 'cod'`)_

- Enables customer **Write Review**, **Initiate Return**, and **Reorder Items** buttons.

- **Returned / RTO Completion:**
- `postex_status` ➔ `6 (Returned)` behaves differently based on booking type:
- **If Forward Booking (RTO - Customer didn't accept):** Sets `order_status` ➔ `'returned'` (and `payment_status` ➔ `'refund_pending'` if paid via RapidPay).
- **If Reverse Booking (Customer Return):** Sets `return_status` ➔ `'completed'` AND `order_status` ➔ `'returned'`.

---

## 5. UI Status Label Visibility Rules

These rules dictate when actual status badges (e.g., in lists or detail cards) are rendered on the frontend and admin panels.

| Status Type        | Visibility Condition                                                           | Notes                                                                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Order Status**   | **Always Shown**                                                               | Represents the primary, overarching lifecycle state of the order.                                                                                                                              |
| **Payment Status** | **Always Shown**                                                               | Indicates the financial standing (Pending, Paid, Refund Pending, etc.).                                                                                                                        |
| **PostEx Status**  | **Conditionally Shown:** `postex_status IS NOT NULL`                           | Only visible once a courier booking is made. Hidden if the order is unfulfilled, or cancelled before a booking occurred.                                                                       |
| **Return Status**  | **Conditionally Shown:** `returns` record exists (`return_status IS NOT NULL`) | Displayed ONLY when a customer actually initiates a return request. Hidden for standard orders, cancellations, or RTOs (failed deliveries that bounce back without a customer return request). |
