# Alzar

Alzar is a point-of-sale app for a water refilling station in Allen, Northern Samar. Staff use it to log orders and see how the day is going.

## Language

**Station**:
The water refilling business that uses Alzar.
_Avoid_: Shop, store

**Product**:
An item the **Station** sells, such as a refill of a given container, with a base price in pesos.
_Avoid_: Item, SKU

**Customer**:
A person saved in the app by name and address, for whom an **Order** is logged.
_Avoid_: Client, buyer

**Order**:
One sale of one **Product** in a given quantity to one **Customer**, logged at a point in time. It is either a **Walk-in order** or a **Delivery order**.
_Avoid_: Transaction, purchase, sale

**Walk-in order**:
An **Order** that the **Customer** picks up at the **Station**. It costs the base price per unit.
_Avoid_: Pickup

**Delivery order**:
An **Order** that the **Station** brings to the **Customer**. It costs the base price plus the **Delivery fee** per unit.
_Avoid_: Deliver (as a noun)

**Delivery fee**:
The extra amount added to each unit of a **Delivery order**, currently ₱5.
_Avoid_: Delivery charge, shipping
