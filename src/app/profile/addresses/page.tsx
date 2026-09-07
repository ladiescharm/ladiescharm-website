import { getAddresses } from "@/app/actions/addresses";
import AddressesClient from "./AddressesClient";

export default async function AddressesPage() {
  const addresses = await getAddresses();

  return (
    <div>
      <h1 className="font-heading text-2xl font-bold text-foreground mb-1">
        My Addresses
      </h1>
      <p className="text-sm text-muted-foreground mb-6">
        Save addresses for faster checkout.
      </p>
      <AddressesClient initialAddresses={addresses} />
    </div>
  );
}
