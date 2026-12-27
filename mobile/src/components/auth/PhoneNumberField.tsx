import { useEffect, useState } from 'react';
import { TextInput, View } from 'react-native';
import { getCountryCallingCode, parsePhoneNumberFromString } from 'libphonenumber-js/mobile';

import CountryCodeField from './CountryCodeField';

interface PhoneNumberFieldProps {
  value: string;
  onChange: (value: string) => void;
}

// Combined country-code + digits input, producing the same "+<callingCode><digits>"
// shape web's react-phone-number-input produces for formData.phoneNumber — no
// client-side validity check here either, matching web (it just sends the string as-is).
export default function PhoneNumberField({ value, onChange }: PhoneNumberFieldProps) {
  const [countryCode, setCountryCode] = useState('');
  const [digits, setDigits] = useState('');

  // Hydrates from an existing `value` (e.g. Settings' Account tab pre-filling the
  // user's already-saved phone_number) once, on mount only — Registration's own use of
  // this field never had a starting value, which is the only reason this component
  // worked without ever reading its own `value` prop until now. Deliberately NOT keyed
  // on `value` beyond mount: every keystroke here calls onChange(), which would
  // otherwise re-parse the very string this component just emitted on every character —
  // an in-progress, not-yet-valid number (e.g. "+90555") can fail to parse back to the
  // same digits, wiping what the user is mid-typing.
  useEffect(() => {
    if (!value) return;
    const parsed = parsePhoneNumberFromString(value);
    if (!parsed) return;
    // Deferred — this effect's own setState calls would otherwise fire synchronously
    // within the effect body, cascading a second render immediately on mount.
    const timeout = setTimeout(() => {
      setCountryCode(parsed.country ?? '');
      setDigits(parsed.nationalNumber);
    }, 0);
    return () => clearTimeout(timeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const emit = (nextCountryCode: string, nextDigits: string) => {
    if (!nextCountryCode || !nextDigits) {
      onChange('');
      return;
    }
    onChange(`+${getCountryCallingCode(nextCountryCode as never)}${nextDigits}`);
  };

  return (
    <View className="flex-row items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950/50 px-2.5 py-2">
      <CountryCodeField
        value={countryCode}
        onChange={(code) => {
          setCountryCode(code);
          emit(code, digits);
        }}
      />
      <TextInput
        value={digits}
        onChangeText={(text) => {
          const cleaned = text.replace(/[^0-9]/g, '');
          setDigits(cleaned);
          emit(countryCode, cleaned);
        }}
        placeholder="Phone number"
        placeholderTextColor="#52525b"
        keyboardType="phone-pad"
        className="flex-1 px-2 py-1 text-zinc-200"
      />
    </View>
  );
}
