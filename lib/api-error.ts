import { NextResponse } from 'next/server';

/** Logs a database or storage error and answers 500 without its details. */
export function serverError(error: { message: string }) {
  console.error('API error:', error.message);
  return NextResponse.json(
    { error: 'Something went wrong. Please try again.' },
    { status: 500 }
  );
}
