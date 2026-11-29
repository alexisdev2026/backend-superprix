declare module "africastalking" {
  interface AfricasTalkingConfig {
    apiKey: string;
    username: string;
  }
  interface SMSSendOptions {
    to: string[];
    message: string;
    from?: string;
  }
  interface AfricasTalkingInstance {
    SMS: {
      send(options: SMSSendOptions): Promise<unknown>;
    };
  }
  function AfricasTalking(config: AfricasTalkingConfig): AfricasTalkingInstance;
  export = AfricasTalking;
}
